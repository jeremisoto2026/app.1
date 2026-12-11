const {
  getBetaConnectionLimit,
  countActiveConnections,
  assertBetaCapacity,
  resetBetaCapacityCache,
} = require("../lib/beta-capacity");

const connected = (uid) => ({
  name: "users/" + uid + "/privateIntegrations/binanceP2P",
  uid,
  data: { connectionStatus: "connected", encryptedCredentials: "x" },
});

describe("closed beta connection capacity", () => {
  beforeEach(() => resetBetaCapacityCache());

  test("defaults to 15 spots and can be disabled with 0", () => {
    expect(getBetaConnectionLimit({})).toBe(15);
    expect(getBetaConnectionLimit({ BETA_MAX_CONNECTIONS_PER_EXCHANGE: "20" })).toBe(20);
    expect(getBetaConnectionLimit({ BETA_MAX_CONNECTIONS_PER_EXCHANGE: "0" })).toBeNull();
  });

  test("counts only connected accounts with credentials, across pages", async () => {
    const pageOne = Array.from({ length: 100 }, (_, index) =>
      index % 2 ? connected("u" + index) : { name: "users/g" + index + "/privateIntegrations/guard", uid: null, data: {} }
    );
    const pageTwo = [connected("last"), { ...connected("off"), data: { connectionStatus: "disconnected" } }];
    const listConnected = jest.fn()
      .mockResolvedValueOnce(pageOne)
      .mockResolvedValueOnce(pageTwo);
    await expect(countActiveConnections(listConnected)).resolves.toBe(51);
    expect(listConnected).toHaveBeenLastCalledWith({ startAfter: pageOne[99].name, limit: 100 });
  });

  test("blocks a new connection once the spots are full", async () => {
    const listConnected = jest.fn().mockResolvedValue([connected("a"), connected("b")]);
    await expect(assertBetaCapacity({
      uid: "new", exchangeName: "Binance", listConnected, existing: null,
      env: { BETA_MAX_CONNECTIONS_PER_EXCHANGE: "2" },
    })).rejects.toMatchObject({ statusCode: 403 });
  });

  test("lets an already connected account reconnect when full", async () => {
    const listConnected = jest.fn().mockResolvedValue([connected("a"), connected("b")]);
    await expect(assertBetaCapacity({
      uid: "a", exchangeName: "Bybit", listConnected,
      existing: { data: { connectionStatus: "connected" } },
      env: { BETA_MAX_CONNECTIONS_PER_EXCHANGE: "2" },
    })).resolves.toBeUndefined();
    expect(listConnected).not.toHaveBeenCalled();
  });

  test("allows a new connection while spots remain", async () => {
    const listConnected = jest.fn().mockResolvedValue([connected("a")]);
    await expect(assertBetaCapacity({
      uid: "new", exchangeName: "Binance", listConnected, existing: null,
      env: { BETA_MAX_CONNECTIONS_PER_EXCHANGE: "2" },
    })).resolves.toMatchObject({ active: 1, limit: 2 });
  });

  test("reuses a recent count instead of scanning the database on every attempt", async () => {
    const listConnected = jest.fn().mockResolvedValue([connected("a"), connected("b")]);
    const attempt = () => assertBetaCapacity({
      uid: "new", exchangeName: "Binance", listConnected, existing: null,
      env: { BETA_MAX_CONNECTIONS_PER_EXCHANGE: "2" },
    });
    await expect(attempt()).rejects.toMatchObject({ statusCode: 403 });
    await expect(attempt()).rejects.toMatchObject({ statusCode: 403 });
    expect(listConnected).toHaveBeenCalledTimes(1);
  });
});
