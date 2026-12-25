import React, { useMemo, useState } from "react";
import { ArrowsRightLeftIcon, CoinsIcon, RouteIcon, TagIcon, TargetIcon } from "./ui/icons";
import { TabIndicator } from "./ui/motion";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

import { formatCurrencyAmount } from "../utils/numberFormatting";

const CRYPTOS = ["USDT", "USDC", "BTC", "ETH", "BNB", "SOL", "XRP", "LTC", "DAI"];
const FIATS = ["EUR", "USD", "VES", "MXN", "COP", "ARS", "BRL", "PEN", "CLP", "GBP"];
const EXCHANGES = ["Binance", "Bybit", "Bitget", "OKX", "KuCoin", "Otro"];
const preciseRate = new Intl.NumberFormat("es-ES", { maximumSignificantDigits: 7 });
const money = (value, currency) => formatCurrencyAmount(value, currency) + " " + currency;

export default function UnifiedSimulator() {
  const [mode, setMode] = useState("p2p");
  const [startWith, setStartWith] = useState("fiat");
  const [crypto, setCrypto] = useState("USDT");
  const [fiat, setFiat] = useState("EUR");
  const [capital, setCapital] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [sellPrice, setSellPrice] = useState("");
  const [buyFee, setBuyFee] = useState("0");
  const [sellFee, setSellFee] = useState("0");
  const [source, setSource] = useState("Binance");
  const [destination, setDestination] = useState("Bybit");

  const result = useMemo(() => {
    const c = Number(capital), b = Number(buyPrice), s = Number(sellPrice);
    const bf = Number(buyFee || 0), sf = Number(sellFee || 0);
    if (![c,b,s,bf,sf].every(Number.isFinite) || c <= 0 || b <= 0 || s <= 0 || bf < 0 || sf < 0 || bf >= 100 || sf >= 100) return null;
    if (mode === "cross" && source === destination) return null;
    const feeBuy = bf / 100, feeSell = sf / 100;
    if (startWith === "crypto") {
      const cryptoIn = c;
      const fiatAfterSell = cryptoIn * s * (1 - feeSell);
      const cryptoAfterRebuy = fiatAfterSell / b * (1 - feeBuy);
      return { initial: cryptoIn, finalCrypto: cryptoAfterRebuy, finalFiat: fiatAfterSell, profitCrypto: cryptoAfterRebuy - cryptoIn, profitFiat: (cryptoAfterRebuy - cryptoIn) * b, percent: (cryptoAfterRebuy / cryptoIn - 1) * 100 };
    }
    const cryptoBought = c / b * (1 - feeBuy);
    const fiatAfterSell = cryptoBought * s * (1 - feeSell);
    return { initial: c, cryptoBought, finalCrypto: cryptoBought, finalFiat: fiatAfterSell, profitFiat: fiatAfterSell - c, profitCrypto: (fiatAfterSell - c) / s, percent: (fiatAfterSell / c - 1) * 100 };
  }, [mode, startWith, capital, buyPrice, sellPrice, buyFee, sellFee, source, destination]);

  const sameExchange = mode === "cross" && source === destination;
  // Selling exactly here returns the starting capital, whichever side it starts on.
  const breakEven = result ? Number(buyPrice) / ((1 - Number(buyFee || 0) / 100) * (1 - Number(sellFee || 0) / 100)) : null;
  const startCurrency = startWith === "fiat" ? fiat : crypto;
  const buyStep = [startWith === "fiat" ? "Compras" : "Recompras", result && money(startWith === "fiat" ? result.cryptoBought : result.finalCrypto, crypto)];
  const sellStep = ["Vendes y recibes", result && money(result.finalFiat, fiat)];
  const steps = startWith === "fiat" ? [buyStep, sellStep] : [sellStep, buyStep];
  const percentLabel = (value) => value.toFixed(2).replace(".", ",") + " %";

  return (
    <div className="jjx-screen p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="jjx-page-head"><div>
          <h1><ArrowsRightLeftIcon aria-hidden="true" />Simulador</h1>
          <p>Calcula un escenario con tus precios y comisiones. No ejecuta órdenes.</p>
        </div></header>
        <div className="jjx-tabs w-fit max-w-full" role="group" aria-label="Tipo de simulación">
          <TabIndicator />
          <button type="button" aria-pressed={mode === "p2p"} onClick={() => setMode("p2p")}>Comercio P2P</button>
          <button type="button" aria-pressed={mode === "cross"} onClick={() => setMode("cross")}>P2P entre plataformas</button>
        </div>
        <div className="sim-layout">
          <form className="jjx-panel operation-form" onSubmit={(event) => event.preventDefault()}>
            {mode === "cross" && (
              <fieldset>
                <legend><RouteIcon aria-hidden="true" />Ruta</legend>
                <div className="operation-field"><Label id="sim-field-1-label" htmlFor="sim-field-1">Exchange de origen</Label><Select value={source} onValueChange={setSource}><SelectTrigger id="sim-field-1" aria-labelledby="sim-field-1-label"><SelectValue /></SelectTrigger><SelectContent>{EXCHANGES.map(x=><SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
                <div className="operation-field"><Label id="sim-field-2-label" htmlFor="sim-field-2">Exchange de destino</Label><Select value={destination} onValueChange={setDestination}><SelectTrigger id="sim-field-2" aria-labelledby="sim-field-2-label"><SelectValue /></SelectTrigger><SelectContent>{EXCHANGES.map(x=><SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
                {sameExchange && <p role="alert" className="jjx-notice jjx-notice-loss is-wide">Selecciona exchanges de origen y destino diferentes.</p>}
              </fieldset>
            )}
            <fieldset>
              <legend><CoinsIcon aria-hidden="true" />Capital</legend>
              <div className="operation-field"><Label id="sim-field-3-label" htmlFor="sim-field-3">Criptomoneda</Label><Select value={crypto} onValueChange={setCrypto}><SelectTrigger id="sim-field-3" aria-labelledby="sim-field-3-label"><SelectValue /></SelectTrigger><SelectContent>{CRYPTOS.map(x=><SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
              <div className="operation-field"><Label id="sim-field-4-label" htmlFor="sim-field-4">Moneda</Label><Select value={fiat} onValueChange={setFiat}><SelectTrigger id="sim-field-4" aria-labelledby="sim-field-4-label"><SelectValue /></SelectTrigger><SelectContent>{FIATS.map(x=><SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
              <div className="operation-field">
                <span id="sim-start-label" className="operation-label">Empiezas con</span>
                <div className="operation-side is-neutral" role="group" aria-labelledby="sim-start-label">
                  <TabIndicator />
                  <button type="button" aria-pressed={startWith === "fiat"} onClick={() => setStartWith("fiat")}>{fiat}</button>
                  <button type="button" aria-pressed={startWith === "crypto"} onClick={() => setStartWith("crypto")}>{crypto}</button>
                </div>
              </div>
              <div className="operation-field"><Label htmlFor="sim-field-6">Capital inicial ({startCurrency})</Label><Input id="sim-field-6" type="number" inputMode="decimal" min="0" step="any" placeholder="Ej. 1000" value={capital} onChange={e=>setCapital(e.target.value)} /></div>
            </fieldset>
            <fieldset>
              <legend><TagIcon aria-hidden="true" />Precios y comisiones</legend>
              <div className="operation-field"><Label htmlFor="sim-field-7">Precio de compra ({fiat}/{crypto})</Label><Input id="sim-field-7" type="number" inputMode="decimal" min="0" step="any" placeholder="0.00" value={buyPrice} onChange={e=>setBuyPrice(e.target.value)} /></div>
              <div className="operation-field"><Label htmlFor="sim-field-8">Precio de venta ({fiat}/{crypto})</Label><Input id="sim-field-8" type="number" inputMode="decimal" min="0" step="any" placeholder="0.00" value={sellPrice} onChange={e=>setSellPrice(e.target.value)} /></div>
              <div className="operation-field"><Label htmlFor="sim-field-9">Comisión compra (%)</Label><Input id="sim-field-9" type="number" inputMode="decimal" min="0" max="99.99" step="any" value={buyFee} onChange={e=>setBuyFee(e.target.value)} /></div>
              <div className="operation-field"><Label htmlFor="sim-field-10">Comisión venta (%)</Label><Input id="sim-field-10" type="number" inputMode="decimal" min="0" max="99.99" step="any" value={sellFee} onChange={e=>setSellFee(e.target.value)} /></div>
            </fieldset>
          </form>
          <section className="jjx-receipt sim-result" aria-labelledby="sim-result-title">
            <div className="jjx-receipt-head">
              <div><strong id="sim-result-title">Resultado estimado</strong><span>{mode === "cross" ? source + " → " + destination : crypto + " / " + fiat}</span></div>
            </div>
            <p className={"sim-profit " + (!result ? "is-empty" : result.profitFiat > 0 ? "text-gain" : result.profitFiat < 0 ? "text-loss" : "")} aria-live="polite">
              {result ? (result.profitFiat > 0 ? "+" : "") + money(result.profitFiat, fiat) : money(0, fiat)}
            </p>
            <p className="sim-profit-note">{result ? percentLabel(result.percent) + " sobre el capital inicial" : "Escribe el capital y los dos precios; se calcula al momento."}</p>
            <dl className="jjx-leaders">
              <div><dt>Empiezas con</dt><dd>{result ? money(result.initial, startCurrency) : "—"}</dd></div>
              {steps.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}
              <div><dt>Equivalente en cripto</dt><dd>{result ? money(result.profitCrypto, crypto) : "—"}</dd></div>
            </dl>
            <div className="sim-break-even">
              <span><TargetIcon aria-hidden="true" />Precio de venta para no perder</span>
              <strong>{breakEven ? preciseRate.format(breakEven) + " " + fiat : "—"}</strong>
            </div>
            <p className="jjx-receipt-foot">Estimación con los datos que has escrito. No garantiza que la orden se ejecute a ese precio.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
