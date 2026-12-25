// The Excel report users download from the history and from each arbitrage.
import { getOperationDate } from "./financialCalculations";
import { buildProfitSeries, groupRealizedSales, niceTicks } from "./profitSeries";
import { EXCEL_LOGO_PNG } from "./excelLogo";
import { buildWorkbook, columnName, createSheet } from "./xlsx";

const NIGHT = "0B1122";
const BLUE = "3A68F0";
const HEADER_BLUE = "2E5CE6";
const INK = "26304D";
const STRONG = "131B33";
const MUTED = "4D5B7C";
const CARD = "F1F5FF";
const ZEBRA = "F5F8FF";
const RULE = "E3E9F7";
const GAIN = "0B7A53";
const LOSS = "C22F49";
const LATEST_ROWS = 15;
const MAX_BARS = 30;
const MAX_CHARTED_CURRENCIES = 3;
const CRYPTO = new Set(["USDT", "USDC", "BTC", "ETH", "BNB", "DAI", "SOL", "XRP", "LTC"]);
const DATE_FORMAT = "dd/mm/yyyy hh:mm";

const number = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : "";
};
const code = (value) => String(value || "").trim().toUpperCase();
const pad = (value) => String(value).padStart(2, "0");
const dayLabel = (date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;

// Only the decimals a value really has, so 1.200 does not read "1.200," in Excel.
const decimals = (value, minimum = 0) => {
  const text = Math.abs(Number(value) || 0).toFixed(8).replace(/0+$/, "");
  return Math.max(minimum, text.length - text.indexOf(".") - 1);
};
const plain = (digits) => "#,##0" + (digits ? "." + "0".repeat(digits) : "");
const amountFormat = (value, currency) => plain(CRYPTO.has(code(currency)) ? decimals(value, 2) : 2);
const signed = (format, suffix = "") => `+${format}${suffix};-${format}${suffix};${format}${suffix}`;
const unit = (currency) => (currency ? ` "${String(currency).replace(/"/g, "")}"` : "");
// Adding many decimals leaves dust like 103,56999999999; eight places is all the app records.
const tidy = (value) => Number(Number(value).toFixed(8));
// Fiat goes to the cent with the same rounding the app shows, so both always read alike.
const inCurrency = (value, currency) => Number(Number(value).toFixed(CRYPTO.has(code(currency)) ? 8 : 2));

const statusOf = (operation) => {
  const raw = code(operation.sourceStatus);
  if (["COMPLETED", "COMPLETE", "4", "50"].includes(raw)) return "Completada";
  if (["CANCELED", "CANCELLED", "5"].includes(raw)) return "Cancelada";
  return operation.source === "binance_p2p" ? "Completada" : "Registrada";
};
const sourceOf = (operation) => (operation.source === "binance_p2p" ? "Binance P2P" : operation.exchange || "Registro manual");

const describe = (operation, results, cryptoSessionIds) => {
  const closes = operation.operation_type === (cryptoSessionIds.has(operation.sessionId) ? "Compra" : "Venta");
  const result = closes ? results[operation.id] : null;
  const known = Boolean(result && result.matchedQuantity > 0);
  const hasFee = number(operation.fee) !== "";
  return {
    operation, closes,
    result: known ? result : null,
    date: getOperationDate(operation.timestamp),
    coverage: !closes ? `No aplica (${operation.operation_type === "Venta" ? "venta" : "compra"})`
      : !result ? "No calculable" : result.fullyMatched ? "Completo" : known ? "Parcial" : "Sin coste conocido",
    feeCurrency: hasFee ? operation.fee_currency || (operation.operation_type === "Venta" ? operation.fiat : operation.crypto) || "" : "",
  };
};

/** Totals of the exported rows, one entry per currency and never added together. */
export const summarizeOperations = (entries) => {
  const currencies = new Map();
  const at = (currency) => {
    if (!currencies.has(currency)) currencies.set(currency, { currency, profit: 0, bought: 0, sold: 0, operations: 0, closed: 0 });
    return currencies.get(currency);
  };
  let closed = 0;
  let winning = 0;
  entries.forEach(({ operation, result }) => {
    const fiat = code(operation.fiat);
    const amount = number(operation.fiat_amount);
    if (fiat && amount !== "") {
      const totals = at(fiat);
      totals.operations += 1;
      if (operation.operation_type === "Compra") totals.bought += amount;
      if (operation.operation_type === "Venta") totals.sold += amount;
    }
    if (!result) return;
    const totals = at(code(result.currency));
    totals.profit += result.profit;
    totals.closed += 1;
    if (result.fullyMatched) {
      closed += 1;
      if (result.profit > 1e-8) winning += 1;
    }
  });
  const list = [...currencies.values()].map((totals) => ({ ...totals, profit: inCurrency(totals.profit, totals.currency), bought: inCurrency(totals.bought, totals.currency), sold: inCurrency(totals.sold, totals.currency) }))
    .sort((a, b) => b.closed - a.closed || b.operations - a.operations);
  return { currencies: list, successRate: closed ? winning / closed : null };
};

const tableHeader = (align = "left") => ({ font: { size: 10, bold: true, color: "FFFFFF" }, fill: HEADER_BLUE, align, wrap: true, indent: align === "center" ? 0 : 1 });
const bodyStyle = (alternate, extra = {}) => ({
  font: { size: 10, color: extra.color || INK, bold: Boolean(extra.bold) },
  fill: alternate ? ZEBRA : "FFFFFF", border: { bottom: ["thin", RULE] },
  align: extra.align || "left", indent: extra.align === "center" ? 0 : 1,
  // Excel shows #### when a number does not fit, so long ones get smaller instead.
  ...(extra.align === "right" ? { shrink: true } : {}), ...(extra.format ? { format: extra.format } : {}),
});

// Column kinds shared by the three tables.
const cellFor = (kind, value, currency, alternate) => {
  if (kind === "date") return [value || "", bodyStyle(alternate, { format: DATE_FORMAT })];
  if (kind === "type") return [value, bodyStyle(alternate, { bold: true, color: value === "Compra" ? GAIN : value === "Venta" ? LOSS : INK })];
  if (kind === "text") return [value, bodyStyle(alternate)];
  if (value === "") return ["", bodyStyle(alternate, { align: "right" })];
  if (kind === "profit") {
    const amount = inCurrency(value, currency);
    return [amount, bodyStyle(alternate, { align: "right", bold: true, color: amount > 0 ? GAIN : amount < 0 ? LOSS : INK, format: signed(amountFormat(amount, currency)) })];
  }
  if (kind === "price") return [value, bodyStyle(alternate, { align: "right", format: plain(decimals(value, 2)) })];
  if (kind === "quantity") return [value, bodyStyle(alternate, { align: "right", format: plain(decimals(value)) })];
  return [inCurrency(value, currency), bodyStyle(alternate, { align: "right", format: amountFormat(value, currency) })];
};
const NUMERIC = new Set(["profit", "price", "quantity", "money"]);

const writeTable = (sheet, top, left, columns, entries, headerHeight = 26) => {
  sheet.height(top, headerHeight);
  columns.forEach(({ header, kind }, i) => sheet.set(top, left + i, header, tableHeader(NUMERIC.has(kind) ? "right" : "left")));
  entries.forEach((entry, index) => {
    sheet.height(top + 1 + index, 20);
    columns.forEach(({ kind, value, currency }, i) => {
      const [content, style] = cellFor(kind, value(entry), currency?.(entry), index % 2 === 1);
      sheet.set(top + 1 + index, left + i, content, style);
    });
  });
  return top + 1 + entries.length;
};

const wordmark = (size) => [
  { text: "JJX", font: { size, bold: true, color: "FFFFFF" } },
  { text: "CAPITAL", font: { size, color: "FFFFFF" } },
];

const buildDetailSheet = (name, title, note, columns, entries, tabColor) => {
  const sheet = createSheet(name, { widths: columns.map(({ width }) => width), tabColor, frozenRows: 3, printTitleRow: 2 });
  const last = columns.length - 1;
  sheet.height(0, 32);
  const band = { font: { size: 14, color: "FFFFFF" }, fill: NIGHT, border: { bottom: ["thick", BLUE] }, indent: 1 };
  sheet.span(0, 0, last, [...wordmark(14), { text: "   " + title, font: { size: 11, color: "C7CFE4" } }], band);
  sheet.height(1, 24);
  sheet.span(1, 0, last, note, { font: { size: 9, color: MUTED }, indent: 1 });
  const end = writeTable(sheet, 2, 0, columns, entries, 36);
  sheet.filter = `A3:${columnName(last)}${end}`;
  return sheet;
};

// Long names would spill over the edge of the summary; the other sheets keep them whole.
const shorten = (text) => { const letters = [...String(text)]; return letters.length > 20 ? letters.slice(0, 19).join("").trimEnd() + "…" : letters.join(""); };
const pair = ({ operation }) => `${operation.crypto || "—"} / ${operation.fiat || "—"}`;
const SUMMARY_COLUMNS = [
  { header: "Fecha", kind: "date", value: ({ date }) => date },
  { header: "Tipo", kind: "type", value: ({ operation }) => operation.operation_type || "—" },
  { header: "Plataforma", kind: "text", value: ({ operation }) => operation.exchange || sourceOf(operation) },
  { header: "Par", kind: "text", value: pair },
  { header: "Cantidad", kind: "quantity", value: ({ operation }) => number(operation.crypto_amount) },
  { header: "Precio", kind: "price", value: ({ operation }) => number(operation.exchange_rate) },
  { header: "Importe", kind: "money", value: ({ operation }) => number(operation.fiat_amount), currency: ({ operation }) => operation.fiat },
  { header: "Beneficio", kind: "profit", value: ({ result }) => (result ? result.profit : ""), currency: ({ result }) => result?.currency },
  { header: "N.º de orden", kind: "text", value: ({ operation }) => operation.order_id || "—" },
  { header: "Arbitraje", kind: "text", value: ({ operation }) => operation.sessionName || "—" },
];
const OPERATION_COLUMNS = [
  { ...SUMMARY_COLUMNS[0], width: 18 }, { ...SUMMARY_COLUMNS[1], width: 11 }, { ...SUMMARY_COLUMNS[2], width: 15 }, { ...SUMMARY_COLUMNS[3], width: 15 },
  { ...SUMMARY_COLUMNS[4], width: 17 }, { ...SUMMARY_COLUMNS[5], width: 15 }, { ...SUMMARY_COLUMNS[6], width: 17 },
  { header: "Comisión", width: 14, kind: "quantity", value: ({ operation }) => number(operation.fee) },
  { header: "Moneda de comisión", width: 14, kind: "text", value: ({ feeCurrency }) => feeCurrency },
  { ...SUMMARY_COLUMNS[7], width: 17 },
  { header: "Moneda de beneficio", width: 14, kind: "text", value: ({ result }) => result?.currency || "" },
  { header: "Estado", width: 14, kind: "text", value: ({ operation }) => statusOf(operation) },
  { ...SUMMARY_COLUMNS[8], width: 25 }, { ...SUMMARY_COLUMNS[9], width: 28 },
  { header: "Fuente", width: 18, kind: "text", value: ({ operation }) => sourceOf(operation) },
];
const CALCULATION_COLUMNS = [
  { ...SUMMARY_COLUMNS[0], width: 18 }, { ...SUMMARY_COLUMNS[1], width: 11 }, { ...SUMMARY_COLUMNS[3], width: 15 },
  { ...SUMMARY_COLUMNS[4], width: 17 }, { ...SUMMARY_COLUMNS[6], width: 17 },
  { header: "Cantidad emparejada", width: 17, kind: "quantity", value: ({ result }) => (result ? tidy(result.matchedQuantity) : "") },
  { header: "Ingreso emparejado", width: 17, kind: "money", value: ({ result }) => (result ? result.matchedProceeds : ""), currency: ({ result }) => result?.currency },
  { header: "Coste emparejado", width: 17, kind: "money", value: ({ result }) => (result ? result.matchedCost : ""), currency: ({ result }) => result?.currency },
  { ...SUMMARY_COLUMNS[7], width: 17 },
  { header: "Moneda de beneficio", width: 14, kind: "text", value: ({ result }) => result?.currency || "" },
  { header: "Cobertura del coste", width: 20, kind: "text", value: ({ coverage }) => coverage },
  { ...SUMMARY_COLUMNS[8], width: 25 },
  { header: "ID de registro", width: 25, kind: "text", value: ({ operation }) => operation.id || "" },
  { header: "Estado de origen", width: 16, kind: "text", value: ({ operation }) => operation.sourceStatus || "" },
];

const buildSummarySheet = ({ title, subtitle, entries, results, summary, cards, details, now, chartData }) => {
  // Margin, ten table columns in five card pairs, margin.
  const sheet = createSheet("Resumen", { widths: [2.5, 18, 12, 17, 17, 18, 14, 17, 18, 20, 20, 2.5], tabColor: HEADER_BLUE });
  const FIRST = 1;
  const LAST = 10;
  const dates = entries.map(({ date }) => date).filter(Boolean).sort((a, b) => a - b);

  const night = (extra = {}) => ({ fill: NIGHT, font: { size: 10, color: "C7CFE4" }, ...extra });
  [12, 24, 20, 12].forEach((height, row) => {
    sheet.height(row, height);
    for (let column = 0; column <= LAST + 1; column += 1) sheet.set(row, column, "", night(row === 3 ? { border: { bottom: ["thick", BLUE] } } : {}));
  });
  sheet.span(1, FIRST, 6, wordmark(18), night({ font: { size: 18, color: "FFFFFF" }, indent: 6 }));
  sheet.span(2, FIRST, 6, subtitle ? `${title} · ${subtitle}` : title, night({ font: { size: 11, color: "C7CFE4" }, indent: 6, shrink: true }));
  sheet.span(1, 7, LAST, dates.length ? `Del ${dayLabel(dates[0])} al ${dayLabel(dates.at(-1))}` : "Fechas no disponibles", night({ align: "right", indent: 1 }));
  sheet.span(2, 7, LAST, `Exportado el ${dayLabel(now)} a las ${pad(now.getHours())}:${pad(now.getMinutes())}`, night({ align: "right", indent: 1 }));
  sheet.picture = { column: 1, x: 10, row: 1, width: 52, height: 52, description: "Logo de JJXCAPITAL",
    data: Uint8Array.from(atob(EXCEL_LOGO_PNG), (character) => character.charCodeAt(0)) };

  sheet.height(4, 14);
  sheet.height(5, 24);
  sheet.height(6, 30);
  cards.forEach(({ label, value, format, tone }, index) => {
    const from = FIRST + index * 2;
    const border = index < 4 ? { right: ["thick", "FFFFFF"] } : {};
    sheet.span(5, from, from + 1, label, { font: { size: 10, color: MUTED }, fill: CARD, border, indent: 1 });
    sheet.span(6, from, from + 1, value, { font: { size: 15, bold: true, color: tone || STRONG }, fill: CARD, border, indent: 1, shrink: true, ...(format ? { format } : {}) });
  });
  let row = 7;

  const heading = (text) => {
    sheet.height(row, 14);
    row += 1;
    sheet.height(row, 24);
    sheet.span(row, FIRST, LAST, text, { font: { size: 12, bold: true, color: STRONG } });
    row += 1;
  };

  if (summary.currencies.length > 1 && !details) {
    heading("Totales por moneda");
    sheet.height(row, 24);
    ["Moneda", "Beneficio realizado", "Comprado", "Vendido", "Operaciones cerradas"].forEach((label, i) =>
      sheet.span(row, FIRST + i * 2, FIRST + i * 2 + 1, label, tableHeader(i ? "right" : "left")));
    row += 1;
    summary.currencies.forEach((totals, index) => {
      sheet.height(row, 20);
      const alternate = index % 2 === 1;
      // Bought and sold are counted in the currency paid, so a crypto result has none.
      const money = (value) => (totals.operations ? cellFor("money", value, totals.currency, alternate) : ["—", bodyStyle(alternate, { align: "right" })]);
      [[totals.currency, bodyStyle(alternate, { bold: true })],
        totals.closed ? cellFor("profit", totals.profit, totals.currency, alternate) : ["—", bodyStyle(alternate, { align: "right" })],
        money(totals.bought), money(totals.sold),
        [totals.closed, bodyStyle(alternate, { align: "right", format: "#,##0" })],
      ].forEach(([value, style], i) => sheet.span(row, FIRST + i * 2, FIRST + i * 2 + 1, value, style));
      row += 1;
    });
  }

  const series = groupRealizedSales(results);
  // One closed operation draws no trend, so only the main currency gets charts for it.
  const charted = summary.currencies.filter(({ currency }, index) => series[currency]?.length > (index ? 1 : 0)).slice(0, MAX_CHARTED_CURRENCIES);
  const onlySales = entries.every(({ operation, result }) => !result || operation.operation_type === "Venta");
  charted.forEach(({ currency }, block) => {
    const points = buildProfitSeries(series[currency]);
    const bars = points.slice(-MAX_BARS);
    const severalYears = new Date(points[0].time).getFullYear() !== new Date(points.at(-1).time).getFullYear();
    const label = ({ time }) => { const day = dayLabel(new Date(time)); return severalYears ? day.slice(0, 6) + day.slice(8) : day.slice(0, 5); };
    const digits = CRYPTO.has(currency) ? Math.max(...points.map(({ profit, total }) => Math.min(6, Math.max(decimals(profit, 2), decimals(total, 2))))) : 2;
    const each = onlySales ? "venta" : "operación cerrada";
    const first = `Beneficio acumulado (${currency})`;
    const second = `Beneficio de cada ${each} (${currency})` + (points.length > MAX_BARS ? ` · últimas ${MAX_BARS}` : "");

    sheet.height(row, 14);
    row += 1;
    sheet.height(row, 24);
    const titleStyle = { font: { size: 12, bold: true, color: STRONG } };
    sheet.span(row, FIRST, 5, first, titleStyle);
    sheet.span(row, 6, LAST, second, titleStyle);
    row += 1;

    // The charts read a hidden sheet: date, result and running total for each currency.
    const base = block * 3;
    chartData.set(0, base, `Fecha ${currency}`);
    chartData.set(0, base + 1, `Beneficio ${currency}`);
    chartData.set(0, base + 2, `Acumulado ${currency}`);
    points.forEach((point, i) => {
      chartData.set(i + 1, base, label(point));
      chartData.set(i + 1, base + 1, inCurrency(point.profit, currency));
      chartData.set(i + 1, base + 2, inCurrency(point.total, currency));
    });
    const range = (column, from) => `'${chartData.name}'!$${columnName(column)}$${from}:$${columnName(column)}$${points.length + 1}`;
    const barStart = points.length - bars.length + 2;
    const lowest = Math.min(...bars.map(({ profit }) => profit));
    const highest = Math.max(0, ...bars.map(({ profit }) => profit));
    // Room under a loss, so its figure does not land on the date.
    const minimum = lowest < 0 ? niceTicks(lowest - (highest - lowest) * 0.12, highest, 8)[0] : null;
    const shared = { row, rows: 10, format: plain(digits), color: HEADER_BLUE, negativeColor: LOSS };
    sheet.charts.push(
      { ...shared, kind: "area", name: first, fromColumn: FIRST, toColumn: 5, toX: 108, categories: points.map(label), values: points.map(({ total }) => inCurrency(total, currency)), categoryRef: range(base, 2), valueRef: range(base + 2, 2) },
      { ...shared, kind: "bar", name: second, fromColumn: 6, toColumn: LAST + 1, minimum, categories: bars.map(label), values: bars.map(({ profit }) => inCurrency(profit, currency)), categoryRef: range(base, barStart), valueRef: range(base + 1, barStart) });
    for (let i = 0; i < 10; i += 1) sheet.height(row + i, 17.5);
    row += 10;
  });
  if (!charted.length) {
    heading("Beneficio");
    sheet.span(row, FIRST, LAST, "Todavía no hay operaciones cerradas en esta exportación. Los gráficos aparecen cuando hay beneficio calculado.", { font: { size: 10, color: MUTED } });
    row += 1;
  }

  if (details?.length) {
    heading("Datos del arbitraje");
    details.forEach(({ label, value, currency, note }, index) => {
      const alternate = index % 2 === 1;
      sheet.height(row, 20);
      sheet.span(row, 1, 3, label, bodyStyle(alternate, { color: MUTED }));
      sheet.span(row, 4, 6, typeof value === "number" && currency ? inCurrency(value, currency) : value, bodyStyle(alternate, {
        bold: true, ...(typeof value === "number" ? { format: currency ? amountFormat(value, currency) + unit(currency) : "#,##0" } : {}) }));
      sheet.span(row, 7, LAST, note || "", bodyStyle(alternate, { color: MUTED }));
      row += 1;
    });
  }

  const latest = entries.slice(0, LATEST_ROWS);
  heading(entries.length > LATEST_ROWS ? `Últimas ${LATEST_ROWS} operaciones de ${entries.length} · la lista completa está en la hoja «Operaciones»` : "Operaciones");
  row = writeTable(sheet, row, FIRST, SUMMARY_COLUMNS.map((column) => (column.kind === "text" ? { ...column, value: (entry) => shorten(column.value(entry)) } : column)), latest);
  return sheet;
};

/**
 * operations: the rows to export. results: realizedProfitByOperation calculated over the full
 * history, so an exported date range still knows what its sales cost.
 */
export const buildExcelReport = ({ title, subtitle = "", operations, results = {}, cryptoSessionIds = new Set(), cards = null, details = null, now = new Date() }) => {
  // Newest first; records without a date go last.
  const entries = operations.map((operation) => describe(operation, results, cryptoSessionIds))
    .sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity) || 0);
  const summary = summarizeOperations(entries);
  const exported = Object.fromEntries(entries.filter(({ result }) => result).map(({ operation, result }) => [operation.id, { ...result, currency: code(result.currency) }]));
  const main = summary.currencies[0];
  const fiat = summary.currencies.find(({ operations: count }) => count) || main;
  const amountCard = (label, value, currency) => ({ label, value, format: amountFormat(value, currency) + unit(currency) });
  const defaultCards = [
    main?.closed
      ? { label: "Beneficio realizado", value: main.profit, format: signed(amountFormat(main.profit, main.currency), unit(main.currency)), tone: main.profit > 0 ? GAIN : main.profit < 0 ? LOSS : STRONG }
      : { label: "Beneficio realizado", value: "Sin cierres" },
    fiat ? amountCard("Comprado", fiat.bought, fiat.currency) : { label: "Comprado", value: "—" },
    fiat ? amountCard("Vendido", fiat.sold, fiat.currency) : { label: "Vendido", value: "—" },
    { label: "Tasa de éxito", value: summary.successRate ?? "—", format: "0.0%" },
    { label: "Operaciones", value: entries.length, format: "#,##0" },
  ];
  const chartData = createSheet("Datos de gráficos", { widths: Array(9).fill(16) });
  const sheets = [
    buildSummarySheet({ title, subtitle, entries, results: exported, summary, cards: cards || defaultCards, details, now, chartData }),
    buildDetailSheet("Operaciones", title, "Cada importe se muestra en su moneda; las monedas distintas no se suman. Usa las flechas de la cabecera para filtrar.", OPERATION_COLUMNS, entries, BLUE),
    buildDetailSheet("Cálculo del beneficio", "Cálculo del beneficio", "Cada cierre se empareja con las operaciones más antiguas todavía abiertas (FIFO). Solo se cuenta el beneficio de la parte con coste conocido.", CALCULATION_COLUMNS, [...entries].reverse(), NIGHT),
  ];
  return buildWorkbook({ sheets, hiddenSheet: chartData.rows.size ? chartData : null, title: `JJXCAPITAL · ${title}`, createdAt: now });
};

/** Cards for one arbitrage, with the same figures its screen shows. */
export const buildArbitrageCards = ({ profit, baseCurrency, percentage, initialCapital, capitalCurrency, fiatBalance, fiatBalanceLabel, fiatCurrency, count }) => {
  const tone = profit > 0 ? GAIN : profit < 0 ? LOSS : STRONG;
  return [
    { label: "Resultado", value: inCurrency(profit, baseCurrency), format: signed(amountFormat(profit, baseCurrency), unit(baseCurrency)), tone },
    Number.isFinite(percentage) ? { label: "ROI", value: percentage / 100, format: signed("0.00%"), tone } : { label: "ROI", value: "Pendiente" },
    initialCapital ? { label: "Capital inicial", value: initialCapital, format: amountFormat(initialCapital, capitalCurrency) + unit(capitalCurrency) } : { label: "Capital inicial", value: "No registrado" },
    { label: fiatBalanceLabel, value: inCurrency(fiatBalance, fiatCurrency), format: amountFormat(fiatBalance, fiatCurrency) + unit(fiatCurrency) },
    { label: "Movimientos", value: count, format: "#,##0" },
  ];
};

export const downloadExcel = (filename, bytes) => {
  // Control characters are not valid in file names.
  // eslint-disable-next-line no-control-regex
  const safeFilename = String(filename).replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-");
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = safeFilename;
  link.style.position = "fixed";
  link.style.left = "-9999px";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Keep the Blob URL alive long enough for slower browsers to start the download.
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
};
