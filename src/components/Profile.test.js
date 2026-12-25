import React from "react";
import ReactDOM from "react-dom/client";
import { act } from "react-dom/test-utils";

jest.mock("../contexts/AuthContext", () => {
  const user = {
    uid: "profile-test-user",
    email: "persona@example.com",
    displayName: "Persona Prueba",
    photoURL: "",
    metadata: { creationTime: "2024-01-01T00:00:00.000Z" },
  };
  return { useAuth: () => ({ user, signOut: jest.fn() }) };
});

jest.mock("../firebase", () => ({ db: {} }));

jest.mock("../services/accountData", () => ({ loadAccountCollection: jest.fn(async () => []) }));

jest.mock("firebase/firestore", () => ({
  doc: jest.fn(() => ({})),
  collection: jest.fn(() => ({})),
  getDoc: jest.fn(async () => ({
    exists: () => true,
    data: () => ({
      nombre: "Persona",
      apellido: "Prueba",
      email: "persona@example.com",
      plan: "free",
      exportsUsed: 0,
      createdAt: { toDate: () => new Date("2024-01-01T00:00:00.000Z") },
    }),
  })),
  onSnapshot: jest.fn((_ref, onNext) => {
    onNext({ exists: () => true, data: () => ({ exportsUsed: 0 }) });
    return () => {};
  }),
}));

const firestoreMocks = jest.requireMock("firebase/firestore");
const accountData = jest.requireMock("../services/accountData");

describe("Profile", () => {
  let Profile;
  let container;
  let root;
  let consoleError;

  const originalPaymentsEnabled = process.env.REACT_APP_PAYMENTS_ENABLED;

  beforeAll(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    process.env.REACT_APP_PAYMENTS_ENABLED = "true";
    Profile = require("./Profile").default;
  });

  afterAll(() => {
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    if (originalPaymentsEnabled === undefined) delete process.env.REACT_APP_PAYMENTS_ENABLED;
    else process.env.REACT_APP_PAYMENTS_ENABLED = originalPaymentsEnabled;
  });

  test("pauses payments during the free beta", async () => {
    process.env.REACT_APP_PAYMENTS_ENABLED = "";
    try {
      await act(async () => {
        root.render(<Profile />);
      });

      expect(container.textContent).toContain("Beta gratuita: pagos en pausa");
      expect(container.textContent).toContain("Disponible al terminar la beta");
      expect(container.textContent).not.toContain("Crear orden para pagar desde un exchange");
      expect(container.textContent).not.toContain("0x4c64b783f1babc0a2fe62f174873f415393c2269");
    } finally {
      process.env.REACT_APP_PAYMENTS_ENABLED = "true";
    }
  });

  beforeEach(() => {
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    firestoreMocks.getDoc.mockReset();
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        nombre: "Persona",
        apellido: "Prueba",
        email: "persona@example.com",
        plan: "free",
        exportsUsed: 0,
        createdAt: { toDate: () => new Date("2024-01-01T00:00:00.000Z") },
      }),
    });
    accountData.loadAccountCollection.mockReset();
    accountData.loadAccountCollection.mockResolvedValue([{ id: "1" }, { id: "2" }]);
    firestoreMocks.onSnapshot.mockReset();
    firestoreMocks.onSnapshot.mockImplementation((_ref, onNext) => {
      onNext({ exists: () => true, data: () => ({ exportsUsed: 0 }) });
      return () => {};
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    act(() => {
      root = ReactDOM.createRoot(container);
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    consoleError.mockRestore();
  });

  test("renders the profile and subscriptions section without crashing", async () => {
    await act(async () => {
      root.render(<Profile />);
    });

    expect(container.textContent).toContain("Información del perfil");
    expect(container.textContent).toContain("Uso de tu cuenta");
    expect(container.textContent).toContain("Arbitrajes creados");
    expect(container.textContent).toContain("2");
    expect(container.textContent).toContain("Elige cómo quieres trabajar");
    expect(container.textContent).toContain("Plan actual");
    expect(container.textContent).toContain("Órdenes registradas");
    expect(container.textContent).toContain("Máximo 300");
    expect(container.textContent).toContain("Máximo 150");
    expect(container.textContent).toContain("Máximo 50");
    expect(container.textContent).toContain("Método de pago");
    expect(container.textContent).toContain("Historial de pagos");
    expect(container.textContent).toContain("15 USDT");
    expect(container.textContent).not.toContain("Pagar con Binance Pay");
    expect(container.textContent).toContain("0x4c64b783f1babc0a2fe62f174873f415393c2269");
    expect(container.textContent).toContain("BNB Smart Chain (BEP20)");
    expect(container.textContent).toContain("La verificación consulta la blockchain");
    expect(container.textContent).toContain("Contactar con soporte");
    const supportLink = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent.trim() === "Contactar con soporte"
    );
    expect(supportLink).toBeTruthy();
    expect(supportLink.getAttribute("href")).toContain("https://mail.google.com/mail/?view=cm");
    expect(supportLink.getAttribute("href")).toContain("to=soportejjxcapital%40gmail.com");
    expect(supportLink.getAttribute("target")).toBe("_blank");
    expect(supportLink.getAttribute("rel")).toContain("noopener");
  });

  test("offers only the exchange payment, without a wallet choice or sender field", async () => {
    await act(async () => {
      root.render(<Profile />);
    });

    expect(container.querySelector("[role=radiogroup]")).toBeNull();
    expect(container.querySelector("#blockchain-sender-address")).toBeNull();
    expect(container.textContent).not.toContain("Mi wallet");
    expect(container.textContent).toContain("Deben llegar 15 USDT exactos.");
    expect(container.textContent).toContain("Crear orden para pagar desde un exchange");
  });

  test("hides the Production payment wallet and checkout in Preview", async () => {
    const originalVercelEnvironment = process.env.REACT_APP_VERCEL_ENV;
    process.env.REACT_APP_VERCEL_ENV = "preview";

    try {
      await act(async () => {
        root.render(<Profile />);
      });

      expect(container.textContent).toContain("Pagos deshabilitados en Preview");
      expect(container.textContent).not.toContain("0x4c64b783f1babc0a2fe62f174873f415393c2269");
      expect(container.textContent).not.toContain("0x55d398326f99059fF775485246999027B3197955");
      expect(container.textContent).not.toContain("Crear orden y pagar con BEP20");
    } finally {
      if (originalVercelEnvironment === undefined) delete process.env.REACT_APP_VERCEL_ENV;
      else process.env.REACT_APP_VERCEL_ENV = originalVercelEnvironment;
    }
  });

  test("keeps the profile visible when the operation counter cannot load", async () => {
    accountData.loadAccountCollection.mockRejectedValueOnce(new Error("Permission denied"));

    await act(async () => {
      root.render(<Profile />);
    });

    expect(container.textContent).toContain("Información del perfil");
    expect(container.textContent).toContain("no se pudo consultar el contador de órdenes");
    expect(container.textContent).toContain("Elige cómo quieres trabajar");
    expect(container.textContent).toContain("Método de pago");
    expect(container.textContent).toContain("Historial de pagos");
  });
});
