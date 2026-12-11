jest.mock("../lib/payments", () => {
  class HttpError extends Error {
    constructor(statusCode, message) {
      super(message);
      this.statusCode = statusCode;
    }
  }
  return {
    HttpError,
    sendJson: jest.fn(),
    requireFirebaseUser: jest.fn(),
    getDocument: jest.fn(),
    errorResponse: jest.fn(),
  };
});

const payments = require("../lib/payments");
const {
  evaluateBetaAccess,
  assertBetaAccess,
  getBetaAccessConfig,
  resetBetaAccessCache,
} = require("../lib/beta-access");

const config = (emails, enabled = true) => ({ enabled, emails: new Set(emails) });

describe("invite-only beta access", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetBetaAccessCache();
  });

  test("stays open while the invite list is not enabled", () => {
    expect(evaluateBetaAccess({ email: "x@y.com" }, config([], false))).toEqual({ allowed: true, status: "open" });
  });

  test("lets in a verified invited email, ignoring case", () => {
    expect(evaluateBetaAccess({ email: "Ana@Mail.com", email_verified: true }, config(["ana@mail.com"])))
      .toEqual({ allowed: true, status: "invited" });
  });

  test("sends uninvited emails to the waitlist", () => {
    expect(evaluateBetaAccess({ email: "otro@mail.com", email_verified: true }, config(["ana@mail.com"])).status)
      .toBe("waitlist");
    expect(evaluateBetaAccess({}, config(["ana@mail.com"])).status).toBe("waitlist");
  });

  test("asks an invited but unverified email to verify first", () => {
    expect(evaluateBetaAccess({ email: "ana@mail.com", email_verified: false }, config(["ana@mail.com"])))
      .toEqual({ allowed: false, status: "verify_email" });
  });

  test("reads the list from systemConfig/betaAccess and caches it for a minute", async () => {
    payments.getDocument.mockResolvedValue({ data: { enabled: true, emails: [" Ana@Mail.com "] } });
    const first = await getBetaAccessConfig(1000);
    await getBetaAccessConfig(30000);
    expect(payments.getDocument).toHaveBeenCalledTimes(1);
    expect(payments.getDocument).toHaveBeenCalledWith("systemConfig/betaAccess");
    expect(first.emails.has("ana@mail.com")).toBe(true);
    await getBetaAccessConfig(62000);
    expect(payments.getDocument).toHaveBeenCalledTimes(2);
  });

  test("server endpoints refuse an uninvited account with 403", async () => {
    payments.getDocument.mockResolvedValue({ data: { enabled: true, emails: ["ana@mail.com"] } });
    await expect(assertBetaAccess({ email: "otro@mail.com", email_verified: true }))
      .rejects.toMatchObject({ statusCode: 403 });
    await expect(assertBetaAccess({ email: "ana@mail.com", email_verified: true }))
      .resolves.toMatchObject({ allowed: true });
  });

  test("an app without the document stays open", async () => {
    payments.getDocument.mockResolvedValue(null);
    await expect(assertBetaAccess({ email: "x@y.com" })).resolves.toMatchObject({ status: "open" });
  });
});
