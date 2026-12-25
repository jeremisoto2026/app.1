jest.mock("../lib/payments", () => ({ ...jest.requireActual("../lib/payments"),
  requireFirebaseUser: jest.fn(), getDocument: jest.fn(), countDocuments: jest.fn(),
  listDocumentsMatchingField: jest.fn(), commitWrites: jest.fn(),
  documentName: (path) => path, createWrite: (path, data) => ({ path, data }), toFields: (data) => data,
}));
const payments = require("../lib/payments");
const createOperation = require("../api/operations/create");

const sessionId = "a".repeat(32);
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY);
let saved;
const send = async (input = {}) => {
  const res = { setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await createOperation({ method: "POST", headers: {}, body: { operationData: {
    exchange: "Binance", operation_type: "Compra", crypto: "USDT", fiat: "EUR", sessionId, exchange_rate: 1, amount: 100, ...input,
  } } }, res);
  return res;
};

beforeEach(() => {
  saved = [];
  payments.commitWrites.mockReset().mockResolvedValue({});
  payments.requireFirebaseUser.mockResolvedValue({ sub: "u" });
  payments.countDocuments.mockResolvedValue(0);
  payments.getDocument.mockImplementation(async (path) => ({ updateTime: "t", data: path.includes("/sessions/")
    ? { status: "active", crypto: "USDT", fiat: "EUR", initialCapitalType: "fiat" } : { plan: "free" } }));
  payments.listDocumentsMatchingField.mockImplementation(async () => saved);
});

test("stores the chosen date, and the current one when none is sent", async () => {
  const date = daysAgo(4);
  expect((await send({ timestamp: date.toISOString() })).body.operation.timestamp).toBe(date.toISOString());
  const res = await send({ timestamp: null });
  expect(Math.abs(Date.now() - new Date(res.body.operation.timestamp))).toBeLessThan(5000);
});

test("rejects future, ancient or unreadable dates", async () => {
  for (const timestamp of [daysAgo(-1).toISOString(), "1990-01-01T00:00:00Z", "ayer"]) {
    expect((await send({ timestamp })).statusCode).toBe(400);
  }
  expect(payments.commitWrites).not.toHaveBeenCalled();
});

test("a late sale cannot come before the first purchase, but a late purchase can", async () => {
  saved = [{ id: "b", data: { operation_type: "Compra", crypto_amount: 100, fiat_amount: 100, timestamp: daysAgo(2).toISOString() } }];
  const early = await send({ operation_type: "Venta", timestamp: daysAgo(3).toISOString() });
  expect(early.statusCode).toBe(409);
  expect(early.body.error).toContain("Anota antes la compra");
  expect((await send({ operation_type: "Venta", timestamp: daysAgo(1).toISOString() })).statusCode).toBe(201);
  const date = daysAgo(3);
  expect((await send({ timestamp: date.toISOString() })).statusCode).toBe(201);
  expect(payments.commitWrites.mock.calls.at(-1)[0][2].data.firstOperationAt).toEqual(date);
});
