import { getOperationDate } from "./financialCalculations";

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

// Groups realized sales by currency, oldest first. Currencies are never mixed.
export const groupRealizedSales = (realizedProfitByOperation = {}) => {
  const byCurrency = {};
  Object.values(realizedProfitByOperation || {}).forEach((sale) => {
    const date = getOperationDate(sale?.timestamp);
    if (!date || !sale.currency || !(sale.matchedQuantity > 0) || !Number.isFinite(sale.profit)) return;
    (byCurrency[sale.currency] ||= []).push({ time: date.getTime(), profit: sale.profit });
  });
  Object.values(byCurrency).forEach((sales) => sales.sort((a, b) => a.time - b.time));
  return byCurrency;
};

// Realized sales that cannot be placed in time, per currency.
export const countUndatedSales = (realizedProfitByOperation = {}) => {
  const counts = {};
  Object.values(realizedProfitByOperation || {}).forEach((sale) => {
    if (sale?.currency && sale.matchedQuantity > 0 && !getOperationDate(sale.timestamp)) counts[sale.currency] = (counts[sale.currency] || 0) + 1;
  });
  return counts;
};

// Running total of the sales inside the period. "month" uses the same 30-day
// window as the summary figures; "all" covers everything on record.
export const buildProfitSeries = (sales = [], period = "all", now = Date.now()) => {
  let total = 0;
  return sales
    .filter(({ time }) => period !== "month" || (time >= now - WINDOW_MS && time <= now))
    .map((sale) => {
      total += sale.profit;
      // Rounding leftovers must not read as a loss of -0,00.
      if (Math.abs(total) < 1e-9) total = 0;
      return { ...sale, total };
    });
};

// Round axis steps (1, 2 or 5 times a power of ten) that always include zero.
export const niceTicks = (min, max, count = 4) => {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  const span = high - low || 1;
  const power = 10 ** Math.floor(Math.log10(span / count));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => span / candidate <= count) || 10 * power;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(high / step - 1e-9));
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
};
