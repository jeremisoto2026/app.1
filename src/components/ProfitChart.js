import React, { useEffect, useMemo, useRef, useState } from "react";
import { TabIndicator } from "./ui/motion";
import { buildProfitSeries, niceTicks } from "../utils/profitSeries";
import { formatCurrencyAmount } from "../utils/numberFormatting";

const HEIGHT = 232;
const PAD = { top: 14, right: 16, bottom: 28, left: 58 };
const TABLE_LIMIT = 50;
const PERIODS = [["month", "30 días"], ["all", "Todo"]];
const DAY_MS = 24 * 60 * 60 * 1000;

const dayLabel = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });
const longDayLabel = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });
const axisLabel = new Intl.NumberFormat("es-ES", { notation: "compact", maximumSignificantDigits: 4 });
const tone = (value) => (value > 0 ? "jjx-gain" : value < 0 ? "jjx-loss" : "");

// Realized profit over time, one currency at a time. The line moves in steps
// because profit only changes when a sale closes.
const ProfitChart = ({ salesByCurrency, undated = {} }) => {
  const currencies = useMemo(
    () => Object.keys(salesByCurrency).sort((a, b) => salesByCurrency[b].length - salesByCurrency[a].length || a.localeCompare(b)),
    [salesByCurrency]
  );
  const [chosen, setChosen] = useState("");
  const [active, setActive] = useState(null);
  const [width, setWidth] = useState(720);
  const plotRef = useRef(null);
  const currency = currencies.includes(chosen) ? chosen : currencies[0];
  const [now] = useState(() => Date.now());
  // Open on the last 30 days unless nothing was sold in them.
  const [period, setPeriod] = useState(() => (buildProfitSeries(salesByCurrency[currency], "month", now).length ? "month" : "all"));
  const series = useMemo(() => buildProfitSeries(salesByCurrency[currency], period, now), [salesByCurrency, currency, period, now]);

  useEffect(() => {
    const node = plotRef.current;
    if (!node || typeof window.ResizeObserver !== "function") return undefined;
    const observer = new window.ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { setActive(null); }, [currency, period]);

  const money = (value) => formatCurrencyAmount(value, currency) + " " + currency;
  const signed = (value) => (value > 0 ? "+" : "") + money(value);
  const total = series.length ? series[series.length - 1].total : 0;

  const [lowest, highest] = series.reduce(([min, max], point) => [Math.min(min, point.total), Math.max(max, point.total)], [0, 0]);
  const ticks = niceTicks(lowest, highest);
  const end = Math.max(now, series.length ? series[series.length - 1].time : now);
  const start = period === "month"
    ? now - 30 * DAY_MS
    : series.length ? series[0].time - Math.max(DAY_MS, (end - series[0].time) * 0.03) : now - 30 * DAY_MS;
  const right = Math.max(PAD.left + 40, width - PAD.right);
  const x = (time) => PAD.left + ((time - start) / (end - start || 1)) * (right - PAD.left);
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const y = (value) => HEIGHT - PAD.bottom - ((value - low) / (high - low)) * (HEIGHT - PAD.bottom - PAD.top);
  const line = `M${x(start).toFixed(1)} ${y(0).toFixed(1)}`
    + series.map((point) => `H${x(point.time).toFixed(1)}V${y(point.total).toFixed(1)}`).join("")
    + `H${right}`;
  const area = `${line}V${y(0).toFixed(1)}H${PAD.left}Z`;
  const dates = [start, (start + end) / 2, end];
  const point = active === null ? null : series[active];

  const pick = (event) => {
    if (!series.length) return;
    const box = plotRef.current.getBoundingClientRect();
    const cursor = event.clientX - box.left;
    let nearest = 0;
    series.forEach((candidate, index) => {
      if (Math.abs(x(candidate.time) - cursor) < Math.abs(x(series[nearest].time) - cursor)) nearest = index;
    });
    setActive(nearest);
  };

  const handleKeys = (event) => {
    const last = series.length - 1;
    const next = { ArrowLeft: Math.max(0, (active ?? series.length) - 1), ArrowRight: Math.min(last, (active ?? -1) + 1), Home: 0, End: last }[event.key];
    if (event.key === "Escape") setActive(null);
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  };

  return (
    <section className="jjx-panel profit-chart" aria-labelledby="profit-chart-heading">
      <header className="profit-chart-head">
        <div>
          <h2 id="profit-chart-heading">Evolución del beneficio</h2>
          <p><strong className={tone(total)}>{signed(total)}</strong> <span>{series.length === 1 ? "1 venta" : series.length + " ventas"}</span></p>
        </div>
        <div className="profit-chart-controls">
          {currencies.length > 1 && (
            <select className="jjx-select" aria-label="Moneda del gráfico" value={currency} onChange={(event) => setChosen(event.target.value)}>
              {currencies.map((code) => <option key={code}>{code}</option>)}
            </select>
          )}
          <div className="jjx-tabs" role="group" aria-label="Periodo del gráfico">
            <TabIndicator />
            {PERIODS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)}>{label}</button>
            ))}
          </div>
        </div>
      </header>

      <div
        ref={plotRef}
        className="profit-chart-plot"
        role="slider"
        tabIndex={series.length ? 0 : -1}
        aria-label={`Ventas del gráfico en ${currency}`}
        aria-disabled={!series.length}
        aria-valuemin={series.length ? 1 : 0}
        aria-valuemax={series.length}
        aria-valuenow={active === null ? series.length : active + 1}
        aria-valuetext={series.length ? `${longDayLabel.format((point || series[series.length - 1]).time)}: acumulado ${signed((point || series[series.length - 1]).total)}` : "Sin ventas en este periodo"}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") setActive(null); }}
        onBlur={() => setActive(null)}
        onKeyDown={handleKeys}
      >
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true">
          <defs>
            <linearGradient id="profit-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.3" />
              <stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? "is-zero" : "is-grid"} x1={PAD.left} x2={right} y1={y(tick)} y2={y(tick)} />
              <text x={PAD.left - 10} y={y(tick) + 4} textAnchor="end">{axisLabel.format(tick)}</text>
            </g>
          ))}
          {dates.map((time, index) => (
            <text key={index} x={x(time)} y={HEIGHT - 8} textAnchor={["start", "middle", "end"][index]}>{dayLabel.format(time)}</text>
          ))}
          {series.length > 0 && (
            <g key={currency + period}>
              <path className="is-area" d={area} />
              <path className="is-line" d={line} pathLength="1" />
              {point
                ? <><line className="is-cursor" x1={x(point.time)} x2={x(point.time)} y1={PAD.top} y2={HEIGHT - PAD.bottom} /><circle className="is-dot" cx={x(point.time)} cy={y(point.total)} r="5" /></>
                : <><circle className="is-ping" cx={right} cy={y(total)} r="4" /><circle className="is-dot is-last" cx={right} cy={y(total)} r="4" /></>}
            </g>
          )}
        </svg>
        {!series.length && <p className="profit-chart-empty">Sin ventas con beneficio conocido en este periodo.</p>}
        {point && (
          <div
            className="profit-chart-tip"
            aria-hidden="true"
            style={{ left: Math.min(Math.max(x(point.time), 96), Math.max(96, width - 96)), top: y(point.total) > 104 ? y(point.total) - 14 : y(point.total) + 88 }}
          >
            <span>{longDayLabel.format(point.time)}</span>
            <strong>{signed(point.total)}</strong>
            <small>Esta venta: <b className={tone(point.profit)}>{signed(point.profit)}</b></small>
          </div>
        )}
      </div>

      {period === "all" && undated[currency] > 0 && (
        <p className="profit-chart-note">{undated[currency] === 1 ? "Falta 1 venta sin fecha." : `Faltan ${undated[currency]} ventas sin fecha.`} Sí cuenta en el beneficio realizado.</p>
      )}

      <table className="sr-only">
        <caption>Últimas ventas del gráfico en {currency}</caption>
        <thead><tr><th scope="col">Fecha</th><th scope="col">Beneficio de la venta</th><th scope="col">Acumulado</th></tr></thead>
        <tbody>
          {series.slice(-TABLE_LIMIT).map((sale, index) => (
            <tr key={sale.time + "-" + index}><td>{longDayLabel.format(sale.time)}</td><td>{signed(sale.profit)}</td><td>{signed(sale.total)}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

export default ProfitChart;
