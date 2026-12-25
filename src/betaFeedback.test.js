jest.mock("../lib/payments", () => {
  class HttpError extends Error {
    constructor(statusCode, message) { super(message); this.statusCode = statusCode; }
  }
  return {
    HttpError, sendJson: jest.fn(), requirePost: jest.fn(), requireFirebaseUser: jest.fn(),
    getDocument: jest.fn(), listDocuments: jest.fn(), commitWrites: jest.fn(),
    createWrite: jest.fn(), errorResponse: jest.fn(),
  };
});

const payments = require("../lib/payments");
const { resetBetaAccessCache } = require("../lib/beta-access");
const { sendFeedback, reportError, inbox, redact } = require("../lib/beta-feedback");

const response = () => ({ setHeader() {} });
const call = async (handler, req) => {
  const res = response();
  await handler({ headers: { "user-agent": "Test" }, ...req }, res);
  return res;
};

describe("beta feedback and error reports", () => {
  let documents;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    resetBetaAccessCache();
    documents = {};
    const reply = (res, statusCode, body) => { res.statusCode = statusCode; res.body = body; };
    payments.sendJson.mockImplementation(reply);
    payments.errorResponse.mockImplementation((res, error) => reply(res, error.statusCode, { error: error.message }));
    payments.requirePost.mockReturnValue(true);
    payments.requireFirebaseUser.mockResolvedValue({ sub: "user-a", email: "ana@mail.com", email_verified: true });
    payments.getDocument.mockImplementation(async (path) => documents[path] ? { updateTime: "v1", data: documents[path] } : null);
    payments.createWrite.mockImplementation((path, data) => ({ path, data }));
    payments.commitWrites.mockImplementation(async (writes) => writes.forEach(({ path, data }) => { documents[path] = data; }));
    payments.listDocuments.mockResolvedValue([]);
  });
  afterEach(() => console.error.mockRestore());

  const saved = (prefix) => Object.entries(documents).filter(([path]) => path.startsWith(prefix)).map(([, data]) => data);

  test("stores an opinion with its author and screen", async () => {
    const res = await call(sendFeedback, { body: { category: "idea", message: "  Más gráficos ", section: "dashboard" } });
    expect(res.statusCode).toBe(200);
    expect(saved("feedback/")).toEqual([expect.objectContaining({
      uid: "user-a", email: "ana@mail.com", category: "idea", message: "Más gráficos", section: "dashboard",
    })]);
  });

  test("refuses empty messages, repeated sends and more than the daily limit", async () => {
    expect((await call(sendFeedback, { body: { message: " " } })).statusCode).toBe(400);
    await call(sendFeedback, { body: { message: "uno dos" } });
    expect((await call(sendFeedback, { body: { message: "uno dos" } })).statusCode).toBe(429);
    documents["users/user-a/betaGuards/feedback"] = {
      startedAt: new Date(Date.now() - 60_000), lastAt: new Date(Date.now() - 60_000), count: 20,
    };
    expect((await call(sendFeedback, { body: { message: "uno dos" } })).statusCode).toBe(429);
    expect(saved("feedback/")).toHaveLength(1);
  });

  test("counts a repeated error once and removes private values", async () => {
    const body = { message: "Fallo de ana@mail.com con " + "k".repeat(40), section: "history" };
    await call(reportError, { body });
    await call(reportError, { body });
    const [error, ...others] = saved("clientErrors/");
    expect(others).toHaveLength(0);
    expect(error).toMatchObject({ message: "Fallo de [correo] con [oculto]", count: 2 });
    expect(JSON.stringify(error)).not.toContain("user-a");
  });

  test("only invited people reach the inbox once the beta is invite-only", async () => {
    documents["systemConfig/betaAccess"] = { enabled: true, emails: ["otro@mail.com"] };
    expect((await call(sendFeedback, { body: { message: "uno dos" } })).statusCode).toBe(403);
    expect((await call(reportError, { body: { message: "Fallo", section: "history" } })).statusCode).toBe(403);
    expect(saved("feedback/")).toHaveLength(0);
    expect(saved("clientErrors/")).toHaveLength(0);
    resetBetaAccessCache();
    documents["systemConfig/betaAccess"].emails.push("ana@mail.com");
    expect((await call(sendFeedback, { body: { message: "uno dos" } })).statusCode).toBe(200);
  });

  test.each(["toString", "constructor", "valueOf", "hasOwnProperty", "__proto__", "nope"])(
    "answers 404 to the unknown action %s", async (action) => {
      const res = await call(require("../api/sessions/[action]"), { method: "POST", query: { action } });
      expect(res.statusCode).toBe(404);
    }
  );

  test("redacts query strings", () => {
    expect(redact("GET https://a.com/x?token=abc fin", 100)).toBe("GET https://a.com/x fin");
  });

  test("only a verified owner opens the inbox", async () => {
    documents["systemConfig/betaAccess"] = { enabled: false, owners: ["ana@mail.com"] };
    expect((await call(inbox, { method: "GET" })).statusCode).toBe(200);
    payments.requireFirebaseUser.mockResolvedValue({ sub: "x", email: "ana@mail.com", email_verified: false });
    expect((await call(inbox, { method: "GET" })).statusCode).toBe(403);
    payments.requireFirebaseUser.mockResolvedValue({ sub: "x", email: "otro@mail.com", email_verified: true });
    expect((await call(inbox, { method: "GET" })).statusCode).toBe(403);
  });
});
