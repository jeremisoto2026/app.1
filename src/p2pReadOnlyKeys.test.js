const binance = require("../lib/binance-p2p");
const bybit = require("../lib/bybit-p2p");

const credentials = { apiKey: "test-api-key-123456", apiSecret: "test-api-secret-123456" };

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

describe("P2P connections only accept read-only API keys", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe("Binance", () => {
    const readOnlyRestrictions = {
      ipRestrict: false,
      enableReading: true,
      enableWithdrawals: false,
      enableInternalTransfer: false,
      permitsUniversalTransfer: false,
      enableSpotAndMarginTrading: false,
      enableMargin: false,
      enableFutures: false,
      enableVanillaOptions: false,
      enablePortfolioMarginTrading: false,
      enableFixApiTrade: false,
      enableFixReadOnly: false,
    };

    test("accepts a key that can only read", async () => {
      global.fetch = jest.fn().mockResolvedValue(jsonResponse(readOnlyRestrictions));

      await expect(binance.assertReadOnlyPermissions(credentials)).resolves.toBe(true);
      const [url, options] = global.fetch.mock.calls[0];
      expect(url).toMatch(/^https:\/\/api\.binance\.com\/sapi\/v1\/account\/apiRestrictions\?/);
      expect(url).toMatch(/&signature=[0-9a-f]{64}$/);
      expect(options.headers["X-MBX-APIKEY"]).toBe(credentials.apiKey);
    });

    test.each([
      "enableWithdrawals",
      "enableSpotAndMarginTrading",
      "enableFutures",
      "permitsUniversalTransfer",
      "enableInternalTransfer",
    ])("rejects a key with %s", async (permission) => {
      global.fetch = jest.fn().mockResolvedValue(jsonResponse({ ...readOnlyRestrictions, [permission]: true }));

      await expect(binance.assertReadOnlyPermissions(credentials)).rejects.toMatchObject({ statusCode: 400 });
    });

    test("fails closed when Binance does not report the permissions", async () => {
      global.fetch = jest.fn().mockResolvedValue(jsonResponse({}));

      await expect(binance.assertReadOnlyPermissions(credentials)).rejects.toMatchObject({ statusCode: 502 });
    });

    test("verifyCredentials checks permissions after the history probe", async () => {
      global.fetch = jest.fn()
        .mockResolvedValueOnce(jsonResponse({ code: "000000", data: [], total: 0, success: true }))
        .mockResolvedValueOnce(jsonResponse({ ...readOnlyRestrictions, enableWithdrawals: true }));

      await expect(binance.verifyCredentials(credentials)).rejects.toMatchObject({ statusCode: 400 });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe("Bybit", () => {
    test("accepts a read-only key with a signed GET", async () => {
      global.fetch = jest.fn().mockResolvedValue(jsonResponse({ retCode: 0, result: { readOnly: 1 } }));

      await expect(bybit.assertReadOnlyPermissions(credentials)).resolves.toBe(true);
      const [url, options] = global.fetch.mock.calls[0];
      expect(url).toMatch(/\/v5\/user\/query-api$/);
      expect(options.method).toBe("GET");
      expect(options.body).toBeUndefined();
      expect(options.headers["X-BAPI-API-KEY"]).toBe(credentials.apiKey);
      expect(options.headers["X-BAPI-SIGN"]).toMatch(/^[0-9a-f]{64}$/);
    });

    test("rejects a read-write key", async () => {
      global.fetch = jest.fn().mockResolvedValue(jsonResponse({ retCode: 0, result: { readOnly: 0 } }));

      await expect(bybit.assertReadOnlyPermissions(credentials)).rejects.toMatchObject({ statusCode: 400 });
    });

    test("fails closed when Bybit does not report readOnly", async () => {
      global.fetch = jest.fn().mockResolvedValue(jsonResponse({ retCode: 0, result: {} }));

      await expect(bybit.assertReadOnlyPermissions(credentials)).rejects.toMatchObject({ statusCode: 502 });
    });

    test("verifyCredentials checks permissions after the order list probe", async () => {
      global.fetch = jest.fn()
        .mockResolvedValueOnce(jsonResponse({ retCode: 0, result: { items: [] } }))
        .mockResolvedValueOnce(jsonResponse({ retCode: 0, result: { readOnly: 0 } }));

      await expect(bybit.verifyCredentials(credentials)).rejects.toMatchObject({ statusCode: 400 });
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(global.fetch.mock.calls[0][1].method).toBe("POST");
    });
  });
});
