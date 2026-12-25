import { calculateDashboardMetrics } from "./financialCalculations";
import { buildProfitSeries, countUndatedSales, groupRealizedSales, niceTicks } from "./profitSeries";

const now = new Date("2026-12-24T12:00:00Z");
const operation = (id, type, day, crypto, fiatAmount, fiat = "EUR") => ({
  id, operation_type: type, crypto: "USDT", fiat, crypto_amount: crypto, fiat_amount: fiatAmount, timestamp: new Date(day),
});
const operations = [
  operation("b1", "Compra", "2026-10-01T10:00:00Z", 300, 270),
  operation("s2", "Venta", "2026-12-20T10:00:00Z", 100, 85),
  operation("s1", "Venta", "2026-10-05T10:00:00Z", 100, 95),
  operation("b2", "Compra", "2026-12-01T10:00:00Z", 100, 100, "USD"),
  operation("s3", "Venta", "2026-12-02T10:00:00Z", 100, 104, "USD"),
  operation("s4", "Venta", "2026-12-03T10:00:00Z", 10, 20, "BRL"),
];
const metrics = calculateDashboardMetrics(operations, now);
const sales = groupRealizedSales(metrics.realizedProfitByOperation);

test("ends on the same totals as the summary figures, one currency at a time", () => {
  expect(Object.keys(sales).sort()).toEqual(["EUR", "USD"]);
  ["EUR", "USD"].forEach((currency) => {
    expect(buildProfitSeries(sales[currency]).at(-1).total).toBeCloseTo(metrics.profitByCurrency[currency]);
    expect(buildProfitSeries(sales[currency], "month", now.getTime()).at(-1).total).toBeCloseTo(metrics.monthlyProfitByCurrency[currency]);
  });
});

test("orders sales by date and leaves out unusable records", () => {
  expect(buildProfitSeries(sales.EUR).map(({ total }) => Math.round(total))).toEqual([5, 0]);
  expect(groupRealizedSales({ a: { profit: 1, currency: "EUR", matchedQuantity: 1, timestamp: null }, b: undefined })).toEqual({});
  expect(countUndatedSales({ a: { profit: 1, currency: "EUR", matchedQuantity: 1, timestamp: null }, b: undefined })).toEqual({ EUR: 1 });
  expect(countUndatedSales(metrics.realizedProfitByOperation)).toEqual({});
  expect(groupRealizedSales()).toEqual({});
  expect(buildProfitSeries()).toEqual([]);
});

test("axis steps include zero and cover the data", () => {
  expect(niceTicks(0, 103)).toEqual([0, 50, 100, 150]);
  expect(niceTicks(0, 0).length).toBeGreaterThan(1);
  [[-425969.78, 12], [0, 51408000], [0.00001, 0.00042], [-8, -3]].forEach(([min, max]) => {
    const ticks = niceTicks(min, max);
    expect(ticks).toContain(0);
    expect(ticks[0]).toBeLessThanOrEqual(min);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
    expect(ticks.length).toBeLessThanOrEqual(7);
  });
});
