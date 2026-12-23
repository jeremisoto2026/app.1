import React from "react";
import ReactDOM from "react-dom/client";
import { act } from "react-dom/test-utils";
import EmailVerificationNotice from "./components/EmailVerificationNotice";

let mockAuth;
jest.mock("./contexts/AuthContext", () => ({ useAuth: () => mockAuth }));

const { requireVerifiedEmail } = require("../lib/verified-email");

describe("server check before storing exchange credentials", () => {
  test.each([undefined, {}, { email_verified: false }, { email_verified: "true" }])("rejects %p", (claims) => {
    expect(() => requireVerifiedEmail(claims)).toThrow(expect.objectContaining({ statusCode: 403 }));
  });

  test("accepts a verified account", () => {
    expect(() => requireVerifiedEmail({ email_verified: true })).not.toThrow();
  });

  test.each([
    ["Binance", "../api/integrations/binance-p2p/connect", "/connect"],
    ["Bybit", "../api/integrations/binance-p2p/connect", "/connect?provider=bybit"],
  ])("%s connection is refused before reading or writing anything", async (_name, modulePath, url) => {
    const payments = require("../lib/payments");
    const res = { status(code) { this.code = code; return this; }, setHeader() { return this; }, json(body) { this.body = body; return this; } };
    jest.resetModules();
    jest.doMock("../lib/payments", () => ({
      ...payments,
      requireFirebaseUser: async () => ({ sub: "user-1", email_verified: false }),
      getDocument: () => { throw new Error("must not read"); },
      commitWrites: () => { throw new Error("must not write"); },
    }));
    await require(modulePath)({ method: "POST", url, headers: {}, body: { apiKey: "k".repeat(20), apiSecret: "s".repeat(20) } }, res);
    jest.dontMock("../lib/payments");
    expect(res.code).toBe(403);
    expect(res.body.error).toMatch(/Verifica tu correo/);
  });
});

describe("EmailVerificationNotice", () => {
  let container;
  let root;
  const render = () => act(async () => { root.render(<EmailVerificationNotice />); });

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    mockAuth = {
      user: { email: "persona@example.com" },
      emailVerified: false,
      sendVerificationEmail: jest.fn(async () => {}),
      refreshEmailVerification: jest.fn(async () => false),
    };
  });

  afterEach(async () => {
    await act(async () => { root.unmount(); });
    container.remove();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test("is hidden for a verified account", async () => {
    mockAuth.emailVerified = true;
    await render();
    expect(container.textContent).toBe("");
  });

  test("resends the email and re-checks the account", async () => {
    await render();
    const [resend, check] = container.querySelectorAll("button");
    await act(async () => { resend.click(); });
    expect(mockAuth.sendVerificationEmail).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("nuevo enlace");
    await act(async () => { check.click(); });
    expect(container.textContent).toContain("todavía no aparece como verificado");
  });
});
