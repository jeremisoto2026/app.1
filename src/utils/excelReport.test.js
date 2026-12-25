import { strFromU8, unzipSync } from "fflate";
import { buildArbitrageCards, buildExcelReport } from "./excelReport";
import { toExcelDate, xmlEscape } from "./xlsx";
import { calculateDashboardSummaryMetrics } from "./financialCalculations";

const op = (id, type, crypto_amount, fiat_amount, day, extra = {}) => ({
  id, operation_type: type, crypto: "USDT", fiat: "EUR", exchange: "Binance", crypto_amount, fiat_amount,
  exchange_rate: fiat_amount / crypto_amount, fee: 0, order_id: "22761407331080000001", timestamp: new Date(2026, 11, day, 9, 30), ...extra,
});
const open = (operations, sessions = [], extra = {}) => {
  const bytes = buildExcelReport({
    title: "Historial de operaciones", operations, results: calculateDashboardSummaryMetrics(operations, sessions).realizedProfitByOperation,
    cryptoSessionIds: new Set(sessions.filter(({ initialCapitalType }) => initialCapitalType === "crypto").map(({ id }) => id)),
    now: new Date(2026, 11, 20, 10), ...extra,
  });
  const files = Object.fromEntries(Object.entries(unzipSync(bytes)).map(([name, data]) => [name, name.endsWith(".png") ? data : strFromU8(data)]));
  Object.entries(files).filter(([name]) => !name.endsWith(".png")).forEach(([name, xml]) => {
    const parsed = new DOMParser().parseFromString(xml, "application/xml");
    if (parsed.querySelector("parsererror")) throw new Error("XML no válido: " + name);
  });
  return files;
};
const cell = (xml, ref) => new RegExp(`<c r="${ref}"[^>]*>(.*?)</c>`).exec(xml)?.[1].replace(/<[^>]+>/g, "");
const basic = [op("b", "Compra", 100, 90, 1), op("s", "Venta", 60, 57, 2), op("s2", "Venta", 40, 35, 3)];

test("builds the summary, the operations and the calculation with the logo and both charts", () => {
  const files = open(basic);
  expect(files["xl/workbook.xml"]).toMatch(/Resumen.*Operaciones.*Cálculo del beneficio.*state="hidden"/s);
  expect(files["xl/media/logo.png"].length).toBeGreaterThan(1000);
  expect(files["xl/charts/chart1.xml"]).toContain("areaChart");
  expect(files["xl/charts/chart2.xml"]).toContain("barChart");
  expect(files["xl/charts/chart3.xml"]).toBeUndefined();
  const summary = files["xl/worksheets/sheet1.xml"];
  expect(["B7", "D7", "F7", "H7", "J7"].map((ref) => cell(summary, ref))).toEqual(["2", "90", "92", "0.5", "3"]);
  // Running total and each sale, oldest first.
  expect([cell(files["xl/worksheets/sheet4.xml"], "B2"), cell(files["xl/worksheets/sheet4.xml"], "C3")]).toEqual(["3", "2"]);
  expect(files["xl/worksheets/sheet2.xml"]).toContain('<autoFilter ref="A3:O6"/>');
});

test("keeps currencies apart, including the crypto result of a crypto-start arbitrage", () => {
  const crypto = { sessionId: "c", crypto: "BTC" };
  const files = open([...basic, op("v", "Compra", 10, 400, 4, { fiat: "VES" }), op("cs", "Venta", 0.05, 4550, 5, crypto), op("cb", "Compra", 0.03, 2550, 6, crypto)],
    [{ id: "c", initialCapitalType: "crypto", crypto: "BTC", fiat: "EUR" }]);
  const summary = files["xl/worksheets/sheet1.xml"];
  expect(summary).toContain("Totales por moneda");
  const rows = [11, 12, 13].map((row) => ["B", "D", "F", "H", "J"].map((column) => cell(summary, column + row)));
  const btc = String(Number((0.03 - (0.05 * 2550) / 4550).toFixed(8)));
  expect(rows).toEqual([["EUR", "2", "2640", "4642", "2"], ["BTC", btc, "—", "—", "1"], ["VES", "—", "400", "0", "0"]]);
  // A single closed operation in a second currency gets no charts of its own.
  expect(files["xl/charts/chart3.xml"]).toBeUndefined();
});

test("a date range keeps the cost of purchases left outside it", () => {
  const files = open([basic[2]], [], { results: calculateDashboardSummaryMetrics(basic).realizedProfitByOperation });
  expect(cell(files["xl/worksheets/sheet1.xml"], "B7")).toBe("-1");
});

test("works without closed operations, dates or amounts", () => {
  const files = open([op("b", "Compra", 100, 90, 1), op("x", "Compra", "", "", 1, { timestamp: null, order_id: null, exchange_rate: undefined })]);
  expect(files["xl/charts/chart1.xml"]).toBeUndefined();
  expect(files["xl/worksheets/sheet1.xml"]).toContain("Todavía no hay operaciones cerradas");
  expect(Object.values(files).join("")).not.toMatch(/NaN|undefined|Infinity/);
});

test("writes names as text, so they cannot run as formulas or break the file", () => {
  const files = open([{ ...basic[0], sessionName: '=HYPERLINK("x")&<b>\u0001\uD83D 😀' }]);
  expect(files["xl/worksheets/sheet2.xml"]).toContain("=HYPERLINK(&quot;x&quot;)&amp;&lt;b&gt; 😀");
  expect(files["xl/worksheets/sheet2.xml"]).not.toContain("<f>");
  expect(xmlEscape("a\u0000b")).toBe("ab");
});

test("lists only the latest operations in the summary and all of them in their sheet", () => {
  const many = Array.from({ length: 40 }, (_, i) => op("o" + i, i % 2 ? "Venta" : "Compra", 10, 9 + (i % 3), 1 + (i % 28)));
  const files = open(many);
  expect(files["xl/worksheets/sheet1.xml"]).toContain("Últimas 15 operaciones de 40");
  expect(files["xl/worksheets/sheet2.xml"]).toContain('<autoFilter ref="A3:O43"/>');
});

test("arbitrage cards show pending figures as text", () => {
  const cards = buildArbitrageCards({ profit: 0, baseCurrency: "EUR", percentage: null, initialCapital: null, fiatBalance: 0, fiatBalanceLabel: "Flujo neto fiat", fiatCurrency: "EUR", count: 0 });
  expect(cards.map(({ value }) => value)).toEqual([0, "Pendiente", "No registrado", 0, 0]);
  expect(toExcelDate(new Date(2026, 0, 1, 12))).toBe(46023.5);
});
