import React from "react";
import ReactDOM from "react-dom/client";
import { act } from "react-dom/test-utils";

jest.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: {
      uid: "dashboard-test-user",
      displayName: "Persona Prueba",
      photoURL: "",
      getIdToken: jest.fn(async () => "dashboard-test-token"),
    },
  }),
}));

jest.mock("../firebase", () => ({ db: {} }));

jest.mock("../services/accountData", () => ({ loadAccountCollection: jest.fn(async () => []) }));

jest.mock("firebase/firestore", () => ({
  collection: jest.fn((...parts) => ({ path: parts.join("/") })),
  doc: jest.fn((...parts) => ({ path: parts.join("/") })),
  getDoc: jest.fn(async () => ({
    exists: () => true,
    data: () => ({ plan: "free" }),
  })),
}));

jest.mock("../utils/financialCalculations", () => ({
  getOperationDate: jest.requireActual("../utils/financialCalculations").getOperationDate,
  calculateDashboardSummaryMetrics: jest.fn(() => ({
    totalOperations: 0,
    profitByCurrency: {},
    monthlyProfitByCurrency: {},
    successRate: 0,
    closedSales: 0,
    winningSales: 0,
  })),
}));

const firestoreMocks = jest.requireMock("firebase/firestore");
const accountData = jest.requireMock("../services/accountData");
const financialMocks = jest.requireMock("../utils/financialCalculations");

const emptySummaryMetrics = {
  totalOperations: 0,
  profitByCurrency: {},
  monthlyProfitByCurrency: {},
  successRate: 0,
  closedSales: 0,
  winningSales: 0,
};

describe("Dashboard Pro promotion", () => {
  let Dashboard;
  let container;
  let root;

  beforeAll(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    Dashboard = require("./Dashboard").default;
  });

  afterAll(() => {
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  let originalFetch;

  beforeEach(() => {
    originalFetch = global.fetch;
    global.fetch = jest.fn(async (url) => ({
      ok: true,
      json: async () => ({ connected: false }),
    }));
    financialMocks.calculateDashboardSummaryMetrics.mockReset();
    financialMocks.calculateDashboardSummaryMetrics.mockReturnValue(emptySummaryMetrics);
    accountData.loadAccountCollection.mockReset();
    accountData.loadAccountCollection.mockResolvedValue([]);
    firestoreMocks.getDoc.mockReset();
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ plan: "free" }),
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
    if (originalFetch) global.fetch = originalFetch;
    else delete global.fetch;
  });

  const renderDashboard = async (onOpenProfile = jest.fn()) => {
    await act(async () => {
      root.render(
        <Dashboard
          onOpenProfile={onOpenProfile}
          onOpenOperations={jest.fn()}
          onOpenHistory={jest.fn()}
          onOpenArbitrages={jest.fn()}
        />
      );
    });
    return onOpenProfile;
  };

  test("shows the Pro promotion for free accounts and opens the profile from its CTA", async () => {
    const onOpenProfile = jest.fn();

    await renderDashboard(onOpenProfile);

    expect(container.textContent).toContain("JJXCAPITAL Pro");
    expect(container.textContent).toContain("15 USDT");
    expect(container.textContent).toContain("Arbitrajes ilimitados");

    const cta = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent.includes("Ver plan Pro")
    );
    expect(cta).toBeTruthy();

    act(() => {
      cta.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
    expect(onOpenProfile).toHaveBeenCalledWith("plan");
  });

  test("shows the Binance and Bybit integration promotion when neither exchange is connected", async () => {
    const onOpenProfile = jest.fn();

    await renderDashboard(onOpenProfile);

    expect(container.textContent).toContain("Conecta Binance y Bybit.");
    expect(container.textContent).toContain("Binance P2P");
    expect(container.textContent).toContain("Bybit P2P");
    expect(container.textContent).toContain("API de solo lectura");

    const cta = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent.includes("Configurar conexiones")
    );
    expect(cta).toBeTruthy();

    act(() => {
      cta.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  test("shows a professional active state and hides the setup button when both exchanges are connected", async () => {
    global.fetch.mockImplementation(async (url) => ({
      ok: true,
      json: async () => ({ connected: true }),
    }));

    await renderDashboard();

    expect(container.textContent).toContain("Binance y Bybit están conectadas.");
    expect(container.textContent).toContain("Ambas conexiones activas");
    expect(container.textContent).toContain("2 de 2 exchanges conectados");
    expect(container.textContent).toContain("Conectado");
    expect(container.textContent).not.toContain("Configurar conexiones");
    expect(container.querySelector(".dashboard-exchanges-connected-state")).toBeTruthy();
  });

  test("offers to complete the setup when only one exchange is connected", async () => {
    global.fetch.mockImplementation(async (url) => ({
      ok: true,
      json: async () => ({ connected: !String(url).includes("provider=bybit") }),
    }));

    await renderDashboard();

    expect(container.textContent).toContain("Ya tienes una conexión activa.");
    expect(container.textContent).toContain("1 de 2 exchanges conectado");
    expect(container.textContent).toContain("Conectado");
    expect(container.textContent).toContain("Pendiente");
    expect(container.textContent).toContain("Completar configuración");
  });

  test("lists the latest operations first and skips the starter guide", async () => {
    financialMocks.calculateDashboardSummaryMetrics.mockReturnValue({ ...emptySummaryMetrics, totalOperations: 3 });
    const operation = (id, day, exchange, extra) => ({
      id, exchange, operation_type: "Compra", crypto: "USDT", crypto_amount: 100, fiat: "EUR", fiat_amount: 92.35, exchange_rate: 0.9235, timestamp: day && new Date(day), ...extra,
    });
    accountData.loadAccountCollection.mockImplementation(async (uid, name) => (
      name === "operations"
        ? [operation("old", "2026-12-01T10:00:00Z", "OKX"), operation("undated", null, "KuCoin"), operation("new", "2026-12-20T10:00:00Z", "Bybit", { operation_type: "Venta" })]
        : []
    ));

    await renderDashboard();

    const rows = Array.from(container.querySelectorAll(".dashboard-recent tbody tr"));
    expect(rows.map((row) => row.querySelector(".is-exchange").textContent)).toEqual(["Bybit", "OKX", "KuCoin"]);
    expect(rows[0].textContent).toContain("Venta");
    expect(rows[0].textContent).toContain("0,9235");
    expect(rows[2].textContent).toContain("Sin fecha");
    expect(container.textContent).not.toContain("Empieza tu registro");
  });

  test("does not show the Pro promotion when the subscription is active", async () => {
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        plan: "pro",
        subscriptionExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      }),
    });

    await renderDashboard();

    expect(container.textContent).not.toContain("JJXCAPITAL Pro");
    expect(container.textContent).not.toContain("Ver plan Pro");
  });
});
