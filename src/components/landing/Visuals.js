import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "../ui/motion";
import { ExchangeName, LiveDot, Spark } from "../ui/marks";
import {
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowsRightLeftIcon,
  BoltIcon,
  CalculatorIcon,
  CoinsIcon,
  DocumentArrowDownIcon,
  LockClosedIcon,
  ShieldCheckIcon,
  TrendUpIcon,
} from "../ui/icons";
import BrandMark from "../BrandMark";

// Words rise one after another out of a hidden edge. The text stays intact for
// screen readers and search because the words keep their spaces.
export const Words = ({ children, from = 0 }) => String(children).split(" ").map((word, index) => (
  <React.Fragment key={index}>
    {index > 0 && " "}
    <span className="jjx-word"><span style={{ "--w": from + index }}>{word}</span></span>
  </React.Fragment>
));

// Everything here is illustrative. None of it is real account data.
const ORDERS = [
  ["Bybit", "Venta", "150,00", "142,50", 4.5],
  ["Binance", "Venta", "300,00", "284,10", 8.1],
  ["Bybit", "Compra", "900,00", "828,00", 0],
  ["Binance", "Venta", "250,00", "237,00", 6.75],
  ["Bybit", "Compra", "600,00", "551,40", 0],
  ["Binance", "Venta", "420,00", "399,42", 12.28],
  ["Bybit", "Compra", "180,00", "165,78", 0],
  ["Binance", "Venta", "350,00", "332,15", 8.94],
];
const ROWS = 3;
const CHART_POINTS = 14;
const FIRST = 20;
const BASE_PROFIT = 210;
const orderAt = (index) => ORDERS[index % ORDERS.length];
const money = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const profitUpTo = (index) => {
  let total = BASE_PROFIT;
  for (let i = 0; i <= index; i += 1) total += orderAt(i)[4];
  return total;
};

// Runs a callback at an interval, only while the node is on screen, the tab is
// visible and the visitor has not paused the animations.
const useTicker = (ref, enabled, delay, onTick) => {
  const callback = useRef(onTick);
  callback.current = onTick;
  useEffect(() => {
    if (!enabled || typeof window.IntersectionObserver !== "function" || prefersReducedMotion()) return undefined;
    let visible = false;
    let hovering = false;
    const node = ref.current;
    const enter = () => { hovering = true; };
    const leave = () => { hovering = false; };
    const observer = new window.IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(node);
    node.addEventListener("pointerenter", enter);
    node.addEventListener("pointerleave", leave);
    const timer = window.setInterval(() => {
      if (visible && !hovering && !document.hidden) callback.current();
    }, delay);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      node.removeEventListener("pointerenter", enter);
      node.removeEventListener("pointerleave", leave);
    };
  }, [ref, enabled, delay]);
};

export const HeroPreview = ({ paused = false }) => {
  const rootRef = useRef(null);
  const bodyRef = useRef(null);
  const [last, setLast] = useState(FIRST);
  useTicker(rootRef, !paused, 2600, () => setLast((value) => value + 1));

  // The newest order slides out from under the header while the others make room.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (last === FIRST || !body?.animate || prefersReducedMotion()) return;
    body.animate(
      [{ transform: `translateY(-${body.rows[0].offsetHeight}px)` }, { transform: "none" }],
      { duration: 520, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
    );
  }, [last]);

  const { line, area, end } = useMemo(() => {
    const totals = Array.from({ length: CHART_POINTS }, (_, i) => profitUpTo(last - CHART_POINTS + 1 + i));
    const low = totals[0] - 6;
    const span = totals[CHART_POINTS - 1] - low + 6;
    const points = totals.map((total, i) => [(i / (CHART_POINTS - 1)) * 392, 88 - ((total - low) / span) * 76]);
    const path = points.map(([x, y], i) => {
      if (!i) return `M${x} ${y.toFixed(1)}`;
      const [px, py] = points[i - 1];
      const mid = (px + x) / 2;
      return `C${mid.toFixed(1)} ${py.toFixed(1)} ${mid.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join("");
    return { line: path, area: path + "H400V96H0Z", end: points[CHART_POINTS - 1] };
  }, [last]);

  const [exchange, type, amount] = orderAt(last);

  return (
    <div className="hero-scene jjx-tilt" ref={rootRef} data-loop>
      <div className="hero-window">
        <div className="hero-window-bar"><span><BrandMark /> Resumen</span><small><LiveDot /> Importación automática</small></div>
        <div className="hero-kpis">
          <div className="hero-kpi"><span>Beneficio</span><strong className="jjx-gain">+{money.format(profitUpTo(last))} EUR</strong></div>
          <div className="hero-kpi"><span>Operaciones</span><strong key={last} className="hero-tick">{108 + last}</strong></div>
        </div>
        <div className="hero-chart" aria-hidden="true">
          <svg viewBox="0 0 400 96" preserveAspectRatio="none">
            <defs>
              <linearGradient id="hero-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.34" />
                <stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path className="is-area" d={area} style={{ d: `path("${area}")` }} fill="url(#hero-area)" />
            <path className="is-line" d={line} style={{ d: `path("${line}")` }} vectorEffect="non-scaling-stroke" />
          </svg>
          <i className="hero-chart-dot" style={{ left: `${end[0] / 4}%`, top: `${end[1] / 0.96}%` }} />
        </div>
        <div className="hero-feed">
          <table className="hero-orders">
            <thead><tr><th scope="col">Operación</th><th scope="col">USDT</th><th scope="col">EUR</th></tr></thead>
            <tbody ref={bodyRef}>
              {Array.from({ length: ROWS + 1 }, (_, i) => last - i).map((index) => {
                const [name, kind, usdt, eur] = orderAt(index);
                return (
                  <tr key={index} className={index > FIRST ? "is-new" : undefined}>
                    <td><ExchangeName name={name} /><span className={"history-kind" + (kind === "Venta" ? " is-sale" : "")}>{kind}</span></td>
                    <td>{usdt}</td>
                    <td>{eur}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="hero-chip hero-chip-order" aria-hidden="true">
        <span className="jjx-tile"><ArrowPathIcon key={last} className="hero-chip-spin" /></span>
        <span><strong>Nueva orden importada</strong><small key={last} className="hero-tick">{exchange} · {type} · {amount} USDT</small></span>
      </div>
      <div className="hero-chip hero-chip-lock" aria-hidden="true">
        <span className="jjx-tile"><LockClosedIcon /></span>
        <span><strong>Solo lectura</strong><small>Sin permiso de retirada</small></span>
      </div>
    </div>
  );
};

const TICKER = [
  [CoinsIcon, "Beneficio por moneda"],
  [BoltIcon, "Arbitrajes"],
  [ArrowPathIcon, "Importación automática"],
  [CalculatorIcon, "Simulador P2P"],
  [DocumentArrowDownIcon, "Exportación a Excel"],
  [ShieldCheckIcon, "APIs de solo lectura"],
  [TrendUpIcon, "ROI de cada arbitraje"],
  [ArrowsRightLeftIcon, "P2P entre plataformas"],
];

export const FeatureTicker = () => (
  <div className="landing-ticker" data-loop aria-hidden="true">
    <div>
      {[0, 1].map((copy) => (
        <ul key={copy}>
          {TICKER.map(([Icon, label]) => <li key={label}><Icon />{label}</li>)}
        </ul>
      ))}
    </div>
  </div>
);

// Orders travel from both exchanges to the logo.
const ImportVisual = () => (
  <div className="fv fv-import">
    <svg viewBox="0 0 520 150" aria-hidden="true">
      {["M70 40C190 40 190 75 260 75", "M70 110C190 110 190 75 260 75", "M260 75H450"].map((d, i) => (
        <g key={d}>
          <path className="fv-wire" d={d} />
          <path className="fv-pulse" d={d} pathLength="100" style={{ "--delay": `${[0, -1.1, -0.5][i]}s` }} />
        </g>
      ))}
    </svg>
    <b className="fv-node is-binance">BN</b>
    <b className="fv-node is-bybit">BY</b>
    <span className="fv-node is-brand"><BrandMark /></span>
    <span className="fv-node is-end"><StackedRows /></span>
  </div>
);
const StackedRows = () => <span className="fv-rows"><i /><i /><i /></span>;

const CurrencyVisual = () => (
  <ul className="fv fv-currency">
    {[["EUR", "€", "+412,30"], ["USDT", "₮", "+18,40"], ["USD", "$", "−2,10"]].map(([code, symbol, amount], i) => {
      const loss = amount.startsWith("−");
      return (
        <li key={code} style={{ "--i": i }}>
          <i>{symbol}</i><Spark currency={code} loss={loss} /><b className={loss ? "jjx-loss" : "jjx-gain"}>{amount} {code}</b>
        </li>
      );
    })}
  </ul>
);

const SimulatorVisual = () => (
  <div className="fv fv-sim">
    <div className="fv-sim-track"><i /><b /></div>
    <p><span>Compra 0,920</span><span>Venta 0,950</span></p>
    <strong className="jjx-gain">+32,61 EUR</strong>
    <small>con 1.000 EUR</small>
  </div>
);

const ArbitrageVisual = () => (
  <div className="fv fv-arb">
    <span className="fv-coin">€</span>
    <svg viewBox="0 0 120 80" aria-hidden="true">
      <path className="fv-wire" d="M12 26C40 6 80 6 108 26" /><path className="fv-pulse" d="M12 26C40 6 80 6 108 26" pathLength="100" />
      <path className="fv-wire" d="M108 54C80 74 40 74 12 54" /><path className="fv-pulse" d="M108 54C80 74 40 74 12 54" pathLength="100" style={{ "--delay": "-1.3s" }} />
    </svg>
    <span className="fv-coin is-crypto">₮</span>
  </div>
);

const ExportVisual = () => (
  <div className="fv fv-export">
    <span className="fv-sheet">{[0, 1, 2, 3].map((row) => <i key={row} style={{ "--i": row }}><u /><u /><u /></i>)}</span>
    <span className="jjx-tile"><DocumentArrowDownIcon /></span>
  </div>
);

// Both exchanges reach the app only through the shield.
export const ShieldVisual = () => (
  <div className="landing-shield" data-loop aria-hidden="true">
    <svg viewBox="0 0 440 116" preserveAspectRatio="none">
      {["M40 30C120 30 130 58 220 58", "M40 86C120 86 130 58 220 58", "M220 58H400"].map((d, i) => (
        <g key={d}>
          <path className="fv-wire" d={d} vectorEffect="non-scaling-stroke" />
          <path className="fv-pulse" d={d} pathLength="100" vectorEffect="non-scaling-stroke" style={{ "--delay": `${[0, -1.1, -0.5][i]}s` }} />
        </g>
      ))}
    </svg>
    <b className="fv-node is-binance">BN</b>
    <b className="fv-node is-bybit">BY</b>
    <span className="shield-core"><ShieldCheckIcon /></span>
    <span className="shield-end"><BrandMark /></span>
  </div>
);

const STEP_VISUALS = [
  () => <div className="sv-form"><i /><i /><b><ArrowRightIcon /></b></div>,
  () => (
    <div className="sv-link">
      <span><b className="fv-node">BN</b><b className="fv-node">BY</b></span>
      <svg viewBox="0 0 100 20" preserveAspectRatio="none"><path className="fv-wire" d="M0 10H100" vectorEffect="non-scaling-stroke" /><path className="fv-pulse" d="M0 10H100" pathLength="100" vectorEffect="non-scaling-stroke" /></svg>
      <BrandMark />
    </div>
  ),
  () => <div className="sv-bars">{[34, 48, 42, 63, 74, 100].map((height, i) => <i key={height} style={{ "--i": i, height: height + "%" }} />)}</div>,
];
export const StepVisual = ({ index }) => {
  const Visual = STEP_VISUALS[index];
  return <div className="landing-feature-visual" data-loop aria-hidden="true"><Visual /></div>;
};

// A line that draws itself behind the closing call. Decorative: it carries no figures.
const CLOSING = "M0 210C70 205 100 176 170 180S270 214 340 196S450 128 530 140S640 172 720 142S830 66 910 78S1030 84 1152 22";
export const ClosingLine = () => (
  <svg className="landing-cta-line" viewBox="0 0 1152 240" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="closing-area" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.26" />
        <stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d={CLOSING + "V240H0Z"} fill="url(#closing-area)" />
    <path className="is-line" d={CLOSING} vectorEffect="non-scaling-stroke" />
  </svg>
);

const VISUALS = { import: ImportVisual, currency: CurrencyVisual, simulator: SimulatorVisual, arbitrage: ArbitrageVisual, export: ExportVisual };
export const FeatureVisual = ({ name }) => {
  const Visual = VISUALS[name];
  return <div className="landing-feature-visual" data-loop aria-hidden="true"><Visual /></div>;
};
