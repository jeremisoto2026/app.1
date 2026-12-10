/**
 * @jest-environment node
 */
const crypto = require("crypto");

describe("Firestore read helpers", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;
  let payments;

  beforeEach(() => {
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env = {
      ...originalEnv,
      VERCEL_ENV: "production",
      FIREBASE_PROJECT_ID: "jjxcapital-2",
      FIREBASE_CLIENT_EMAIL: "service@jjxcapital-2.iam.gserviceaccount.com",
      FIREBASE_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }),
    };
    global.fetch = jest.fn(async (url) => {
      if (String(url).startsWith("https://oauth2.googleapis.com/token")) {
        return { ok: true, status: 200, json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => [{ result: { aggregateFields: { total: { integerValue: "42" } } } }],
      };
    });
    jest.isolateModules(() => {
      payments = require("../lib/payments");
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  test("uses a single COUNT aggregation instead of listing every document", async () => {
    await expect(payments.countDocuments("users/abc/operations", 301)).resolves.toBe(42);

    const firestoreCalls = global.fetch.mock.calls.filter(([url]) => String(url).includes("firestore.googleapis.com"));
    expect(firestoreCalls).toHaveLength(1);
    const [url, options] = firestoreCalls[0];
    expect(url).toBe("https://firestore.googleapis.com/v1/projects/jjxcapital-2/databases/(default)/documents/users/abc:runAggregationQuery");
    expect(JSON.parse(options.body)).toEqual({
      structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId: "operations" }] },
        aggregations: [{ alias: "total", count: { upTo: "301" } }],
      },
    });
  });

  test("lists recent payments newest first with a bounded ordered query", async () => {
    global.fetch.mockImplementation(async (url) => (String(url).startsWith("https://oauth2")
      ? { ok: true, status: 200, json: async () => ({ access_token: "token", expires_in: 3600 }) }
      : {
        ok: true,
        status: 200,
        json: async () => [{
          document: {
            name: "projects/jjxcapital-2/databases/(default)/documents/users/abc/payments/p1",
            fields: { status: { stringValue: "paid" } },
          },
        }],
      }));

    const documents = await payments.listRecentDocuments("users/abc/payments", "createdAt", 50);

    expect(documents).toEqual([expect.objectContaining({ id: "p1", data: { status: "paid" } })]);
    const [url, options] = global.fetch.mock.calls.find(([calledUrl]) => String(calledUrl).includes("firestore"));
    expect(url).toBe("https://firestore.googleapis.com/v1/projects/jjxcapital-2/databases/(default)/documents/users/abc:runQuery");
    expect(JSON.parse(options.body).structuredQuery).toEqual({
      from: [{ collectionId: "payments" }],
      orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
      limit: 50,
    });
  });

  test("refuses a malformed aggregation response", async () => {
    global.fetch.mockImplementation(async (url) => (String(url).startsWith("https://oauth2")
      ? { ok: true, status: 200, json: async () => ({ access_token: "token", expires_in: 3600 }) }
      : { ok: true, status: 200, json: async () => [{ readTime: "2026-12-10T00:00:00Z" }] }));
    await expect(payments.countDocuments("users/abc/sessions", 151)).rejects.toMatchObject({ statusCode: 503 });
  });
});
