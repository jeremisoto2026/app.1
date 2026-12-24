import React from "react";

const SYMBOLS = {
  EUR: "€", USD: "$", GBP: "£", VES: "Bs", ARS: "$", MXN: "$", COP: "$", CLP: "$", BRL: "R$", PEN: "S/",
  USDT: "₮", USDC: "$", BTC: "₿", ETH: "Ξ",
};
const symbolOf = (code) => SYMBOLS[code] || String(code || "?").slice(0, 1);

// Two overlapped coins for a pair such as EUR / USDT. Decorative: the pair is always written beside it.
export const CoinPair = ({ fiat = "EUR", crypto = "USDT" }) => (
  <span className="jjx-coins" aria-hidden="true">
    <i data-symbol={symbolOf(fiat)} />
    <i className="is-crypto" data-symbol={symbolOf(crypto)} />
  </span>
);

// Exchange name with its small mark. The mark is drawn in CSS so the text stays just the name.
export const ExchangeName = ({ name }) => (name
  ? <span className="jjx-exchange" data-exchange={String(name).toLowerCase().replace(/[^a-z]/g, "")}>{name}</span>
  : "—");

export const LiveDot = () => <i className="jjx-live-dot" aria-hidden="true" />;

// Tick that draws itself when something has just been saved.
export const DrawnCheck = () => (
  <svg className="jjx-drawn-check" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="10" pathLength="1" />
    <path d="M7.5 12.4l3 3 6-6.4" pathLength="1" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => <path key={turn} className="is-ray" d="M12 -1v-5" transform={`rotate(${turn} 12 12)`} pathLength="1" />)}
  </svg>
);

// Each currency has its own line on its own scale: amounts in different currencies are never compared.
const TRENDS = { EUR: "M2 22L14 18L26 20L40 12L54 15L68 7L82 9L98 3", USDT: "M2 20L16 21L30 14L44 17L58 10L72 12L86 5L98 6", USD: "M2 6L16 9L30 7L44 14L58 12L72 19L86 17L98 21" };
export const Spark = ({ currency, loss = false }) => (
  <svg className={"jjx-spark" + (loss ? " is-loss" : "")} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d={TRENDS[currency]} vectorEffect="non-scaling-stroke" />
  </svg>
);

// Share of successful sales as a ring next to its figure.
export const RateRing = ({ value }) => (
  <svg className="jjx-ring" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
    <circle cx="18" cy="18" r="15" />
    <circle className="is-value" cx="18" cy="18" r="15" pathLength="100" style={{ "--ring": Math.max(0, Math.min(100, value)) }} />
  </svg>
);

// A gold coin with real thickness that turns in space. Decorative.
const EDGE = [-3, -2, -1, 0, 1, 2, 3];
export const Coin3D = ({ symbol, className = "" }) => (
  <span className={"jjx-coin3d " + className} aria-hidden="true">
    <span>
      {EDGE.map((z) => <i key={z} style={{ "--z": z }} />)}
      <b data-symbol={symbol} />
      <b className="is-back" data-symbol={symbol} />
    </span>
  </span>
);
