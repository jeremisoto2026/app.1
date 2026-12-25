let mockListeners = [];
jest.mock("./firebase", () => ({ db: {}, auth: {} }));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn((db, ...parts) => parts.join("/")),
  onSnapshot: jest.fn(),
}));
jest.mock("./services/errorReporting", () => ({ reportError: jest.fn() }));

const firestore = require("firebase/firestore");
const { loadAccountCollection, clearAccountData, trackServerChange } = require("./services/accountData");

const snapshot = (records, { fromCache = false, changes = 1 } = {}) => ({
  metadata: { fromCache },
  docs: records.map(({ id, ...data }) => ({ id, data: () => data })),
  docChanges: () => Array(changes).fill({}),
});
const flush = async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };

describe("shared account data", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockListeners = [];
    firestore.collection.mockImplementation((db, ...parts) => parts.join("/"));
    firestore.onSnapshot.mockReset();
    firestore.onSnapshot.mockImplementation((path, options, next, error) => {
      const listener = { path, next, error, stop: jest.fn() };
      mockListeners.push(listener);
      return listener.stop;
    });
    clearAccountData();
  });
  afterEach(() => jest.useRealTimers());

  test("several screens share one read and receive later changes", async () => {
    const first = loadAccountCollection("user-a", "operations");
    const second = loadAccountCollection("user-a", "operations");
    mockListeners[0].next(snapshot([{ id: "1", crypto: "USDT" }]));
    expect(await first).toEqual([{ id: "1", crypto: "USDT" }]);
    (await second).push("only in this screen");

    mockListeners[0].next(snapshot([{ id: "1" }, { id: "2" }]));
    expect(await loadAccountCollection("user-a", "operations")).toHaveLength(2);
    expect(mockListeners).toHaveLength(1);
    expect(mockListeners[0].path).toBe("users/user-a/operations");
  });

  test("never shows one account the data of another", async () => {
    const first = loadAccountCollection("user-a", "operations");
    mockListeners[0].next(snapshot([{ id: "private" }]));
    await first;
    const second = loadAccountCollection("user-b", "operations");
    expect(mockListeners[0].stop).toHaveBeenCalled();
    mockListeners[1].next(snapshot([]));
    expect(await second).toEqual([]);
  });

  test("an empty answer without connection is a failure, and the next load retries", async () => {
    const first = loadAccountCollection("user-a", "operations");
    mockListeners[0].next(snapshot([], { fromCache: true }));
    await expect(first).rejects.toThrow("Sin conexión");
    const retry = loadAccountCollection("user-a", "operations");
    mockListeners[1].next(snapshot([{ id: "1" }]));
    expect(await retry).toHaveLength(1);
  });

  test("a load after a server change waits for that change", async () => {
    const first = loadAccountCollection("user-a", "sessions");
    mockListeners[0].next(snapshot([]));
    await first;
    trackServerChange("sessions")();

    let result = null;
    loadAccountCollection("user-a", "sessions").then((items) => { result = items; });
    mockListeners[0].next(snapshot([], { changes: 0 }));
    await flush();
    expect(result).toBeNull();
    mockListeners[0].next(snapshot([{ id: "new" }]));
    await flush();
    expect(result).toEqual([{ id: "new" }]);
  });

  test("does not wait when the change arrived before the server answered", async () => {
    const first = loadAccountCollection("user-a", "sessions");
    mockListeners[0].next(snapshot([]));
    await first;
    const changed = trackServerChange("sessions");
    mockListeners[0].next(snapshot([{ id: "new" }]));
    changed();
    expect(await loadAccountCollection("user-a", "sessions")).toEqual([{ id: "new" }]);
  });

  test("reads again when the change never arrives", async () => {
    const first = loadAccountCollection("user-a", "sessions");
    mockListeners[0].next(snapshot([]));
    await first;
    trackServerChange("sessions")();
    const next = loadAccountCollection("user-a", "sessions");
    await flush();
    jest.advanceTimersByTime(3000);
    await flush();
    expect(mockListeners).toHaveLength(2);
    mockListeners[1].next(snapshot([{ id: "new" }]));
    expect(await next).toEqual([{ id: "new" }]);
  });
});
