import React, { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { AnimatedFigure } from "./ui/motion";
import { useAuth } from "../contexts/AuthContext";
import ProfitChart from "./ProfitChart";
import { countUndatedSales, groupRealizedSales } from "../utils/profitSeries";
import { calculateArbitrageSessionResult, calculateDashboardSummaryMetrics, getOperationDate } from "../utils/financialCalculations";
import { isProSubscriptionActive } from "../utils/planLimits";
import { formatCurrencyAmount } from "../utils/numberFormatting";
import { loadBybitPreviewOperations } from "../utils/bybitP2POperations";
import {
  ArrowRightIcon,
  CalculatorIcon,
  CheckCircleIcon,
  ClockIcon,
  CoinsIcon,
  CrownIcon,
  DocumentArrowDownIcon,
  DocumentTextIcon,
  PlugsIcon,
  StackIcon,
  TrendUpIcon,
  BoltIcon,
  ChartBarIcon,
  ChartBarSquareIcon,
  DocumentPlusIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  SunIcon,
  ExclamationTriangleIcon,
  MoonIcon,
} from "./ui/icons";
import BrandMark from "./BrandMark";
import { Coin3D, CoinPair, ExchangeName, LiveDot, RateRing } from "./ui/marks";

const paymentsPaused = process.env.REACT_APP_PAYMENTS_ENABLED !== "true";

// Figures count up on the first visit only; coming back shows them at once.
let figuresPlayed = false;
const wholeNumber = (value) => String(Math.round(value));
const RECENT_LIMIT = 8;
const ARBITRAGE_LIMIT = 4;
const recentDate = new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const precise = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 8 });
const formatPrecise = (value) => {
  const number = Number(value);
  return value === null || value === undefined || value === "" || !Number.isFinite(number) ? "—" : precise.format(number);
};

// Latest trades first; records without a usable date go last.
const pickRecentOperations = (operations) => operations
  .map((operation) => ({ ...operation, date: getOperationDate(operation.timestamp) }))
  .sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity) || 0)
  .slice(0, RECENT_LIMIT);

const emptyMetrics = {
  totalOperations: 0,
  profitByCurrency: {},
  monthlyProfitByCurrency: {},
  successRate: 0,
  closedSales: 0,
  winningSales: 0,
};

const Dashboard = ({ onOpenProfile, onOpenOperations, onOpenHistory, onOpenArbitrages, theme, onToggleTheme }) => {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState(emptyMetrics);
  const [activeArbitrages, setActiveArbitrages] = useState([]);
  const [recentOperations, setRecentOperations] = useState([]);
  const [playFigures] = useState(() => !figuresPlayed);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionsWarning, setSessionsWarning] = useState("");
  const [hasActivePro, setHasActivePro] = useState(null);
  const [exchangeConnections, setExchangeConnections] = useState({ binance: null, bybit: null, loading: true, error: false });

  useEffect(() => {
    let cancelled = false;

    if (!user?.uid) {
      setHasActivePro(null);
      return () => { cancelled = true; };
    }

    setHasActivePro(null);
    getDoc(doc(db, "users", user.uid))
      .then((snapshot) => {
        if (cancelled) return;
        setHasActivePro(isProSubscriptionActive(snapshot.exists() ? snapshot.data() : {}));
      })
      .catch((profileError) => {
        console.warn("No se pudo comprobar el plan para el resumen:", profileError);
        if (!cancelled) setHasActivePro(null);
      });

    return () => { cancelled = true; };
  }, [user?.uid]);

  useEffect(() => {
    let cancelled = false;

    const checkExchangeConnections = async () => {
      if (!user?.getIdToken) {
        setExchangeConnections({ binance: null, bybit: null, loading: false, error: true });
        return;
      }

      setExchangeConnections((current) => ({ ...current, loading: true }));
      try {
        const token = await user.getIdToken();
        const headers = { Authorization: "Bearer " + token };
        const fetchStatus = async (path) => {
          const response = await fetch(path, { method: "GET", headers, cache: "no-store" });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error || "No se pudo comprobar la conexión.");
          return payload;
        };

        const [binanceStatus, bybitStatus] = await Promise.all([
          fetchStatus("/api/integrations/binance-p2p/status"),
          fetchStatus("/api/integrations/binance-p2p/status?provider=bybit"),
        ]);

        if (!cancelled) {
          setExchangeConnections({
            binance: Boolean(binanceStatus.connected),
            bybit: Boolean(bybitStatus.connected),
            loading: false,
            error: false,
          });
        }
      } catch (statusError) {
        console.warn("No se pudo comprobar el estado de las conexiones P2P:", statusError);
        if (!cancelled) {
          setExchangeConnections({ binance: null, bybit: null, loading: false, error: true });
        }
      }
    };

    checkExchangeConnections();
    return () => { cancelled = true; };
  }, [user?.uid]);

  useEffect(() => { if (!loading) figuresPlayed = true; }, [loading]);

  const exchangeConnectionsKnown = !exchangeConnections.loading && !exchangeConnections.error;
  const connectedExchangeCount = [exchangeConnections.binance, exchangeConnections.bybit]
    .filter(Boolean).length;
  const bothExchangesConnected = exchangeConnectionsKnown && connectedExchangeCount === 2;

  useEffect(() => {
    let cancelled = false;

    const fetchDashboard = async () => {
      if (!user) {
        setMetrics(emptyMetrics);
        setRecentOperations([]);
        setActiveArbitrages([]);
        setError("");
        setSessionsWarning("");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      setSessionsWarning("");
      try {
        const snapshot = await getDocs(collection(db, "users", user.uid, "operations"));
        const operations = snapshot.docs.map((operationDoc) => ({
          id: operationDoc.id,
          ...operationDoc.data(),
        }));
        operations.push(...await loadBybitPreviewOperations(user));
        let sessions = [];
        try {
          const sessionsSnapshot = await getDocs(collection(db, "users", user.uid, "sessions"));
          sessions = sessionsSnapshot.docs.map((sessionDoc) => ({
            id: sessionDoc.id,
            ...sessionDoc.data(),
          }));
        } catch (sessionsError) {
          // Keep operation-level figures available if session access is denied.
          console.warn("No se pudieron cargar los arbitrajes del resumen:", sessionsError);
          if (!cancelled) setSessionsWarning("No se pudieron cargar los arbitrajes. Las métricas de operaciones siguen visibles, pero los resultados de sesiones iniciadas en cripto y el contador de arbitrajes pueden estar incompletos. Comprueba las reglas de Firestore.");
        }
        const calculated = calculateDashboardSummaryMetrics(operations, sessions);
        if (!cancelled) {
          setMetrics(calculated);
          setRecentOperations(pickRecentOperations(operations));
          setActiveArbitrages(sessions
            .filter((session) => session.status === "active")
            .sort((a, b) => (getOperationDate(b.createdAt)?.getTime() || 0) - (getOperationDate(a.createdAt)?.getTime() || 0))
            .map((session) => ({ ...session, result: calculateArbitrageSessionResult(session, operations) })));
        }
      } catch (loadError) {
        console.error("Error al cargar el resumen:", loadError);
        if (!cancelled) setError("No se ha podido cargar el resumen. Comprueba tu conexión y vuelve a intentarlo.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchDashboard();
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const profitEntries = useMemo(
    () => Object.entries(metrics.profitByCurrency || {}).filter(([, amount]) => Number.isFinite(amount))
      .sort(([a], [b]) => a.localeCompare(b)),
    [metrics.profitByCurrency]
  );
  const monthlyEntries = useMemo(
    () => Object.entries(metrics.monthlyProfitByCurrency || {}).filter(([, amount]) => Number.isFinite(amount))
      .sort(([a], [b]) => a.localeCompare(b)),
    [metrics.monthlyProfitByCurrency]
  );

  const salesByCurrency = useMemo(() => groupRealizedSales(metrics.realizedProfitByOperation), [metrics.realizedProfitByOperation]);
  const undatedSales = useMemo(() => countUndatedSales(metrics.realizedProfitByOperation), [metrics.realizedProfitByOperation]);

  const formatAmount = (amount, currency) => `${formatCurrencyAmount(amount, currency)} ${currency}`;

  if (loading) {
    return (
      <div className="jjx-screen dashboard-page">
        <div className="dashboard-container">
          <header className="jjx-page-head"><h1><ChartBarIcon aria-hidden="true" />Resumen</h1></header>
          <p className="sr-only" role="status">Preparando tu resumen</p>
          <div className="dashboard-loading" aria-hidden="true">
            <div className="jjx-panel dashboard-kpis">
              {[0, 1, 2, 3, 4].map((cell) => <div key={cell}><div className="jjx-skeleton" /><div className="jjx-skeleton" /></div>)}
            </div>
            <div className="dashboard-main">
              <div className="jjx-panel dashboard-recent">{[0, 1, 2, 3, 4, 5, 6].map((row) => <div key={row} className="jjx-skeleton" />)}</div>
              <div className="jjx-panel dashboard-side"><div className="jjx-skeleton" /></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="jjx-screen dashboard-page">
        <div className="dashboard-container">
          <div className="jjx-state jjx-state-error" role="alert">
            <span className="jjx-state-icon"><ChartBarSquareIcon aria-hidden="true" /></span>
            <h2>No se pudo cargar el resumen</h2>
            <p>{error}</p>
            <button type="button" className="jjx-btn jjx-btn-primary" onClick={() => window.location.reload()}>
              Volver a intentar <ArrowRightIcon aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderProfit = (entries, emptyText) => entries.length
    ? entries.map(([currency, amount]) => (
      <span key={currency} className={"jjx-amount " + (amount > 0 ? "jjx-gain" : amount < 0 ? "jjx-loss" : "")}>
        <AnimatedFigure value={amount} play={playFigures} format={(shown) => formatAmount(shown, currency)} />
      </span>
    ))
    : <small>{emptyText}</small>;

  return (
    <div className="jjx-screen dashboard-page">
      <div className="dashboard-container">
        {sessionsWarning && (
          <div role="status" className="jjx-notice jjx-notice-caution">
            <ExclamationTriangleIcon aria-hidden="true" /><span>{sessionsWarning}</span>
          </div>
        )}

        <header className="dashboard-topbar">
          <span className="dashboard-brand" aria-hidden="true">
            <BrandMark />
            <span>JJX<span className="jjx-brand-dim">CAPITAL</span></span>
          </span>
          <div className="dashboard-topbar-actions">
            <button
              type="button"
              className="jjx-theme-toggle"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              title={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
            >
              {theme === "dark" ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
              <span>{theme === "dark" ? "Tema claro" : "Tema oscuro"}</span>
            </button>
            <button
              type="button"
              className="dashboard-profile-button"
              onClick={() => onOpenProfile()}
              aria-label="Abrir perfil y configuración de cuenta"
            >
              {user?.photoURL
                ? <img src={user.photoURL} alt="" className="dashboard-avatar" />
                : <UserCircleIcon aria-hidden="true" />}
              <span>Mi perfil</span>
            </button>
          </div>
        </header>

        <header className="jjx-page-head">
          <h1><ChartBarIcon aria-hidden="true" />Resumen</h1>
          <div className="dashboard-welcome-actions">
            <button type="button" className="jjx-btn jjx-btn-primary" onClick={onOpenOperations}>
              <DocumentPlusIcon aria-hidden="true" /> Registrar operación
            </button>
          </div>
        </header>

        <section aria-label="Indicadores principales">
          <dl className="jjx-panel dashboard-kpis">
            <div>
              <dt><span className="jjx-tile"><CoinsIcon aria-hidden="true" /></span>Beneficio realizado</dt>
              <dd>{renderProfit(profitEntries, "Aparecerá cuando cierres ventas con su coste de compra.")}</dd>
            </div>
            <div className="is-month">
              <dt><span className="jjx-tile"><TrendUpIcon aria-hidden="true" /></span>Beneficio en 30 días</dt>
              <dd>{renderProfit(monthlyEntries, "Aún no hay resultados recientes.")}</dd>
            </div>
            <div><dt><span className="jjx-tile"><StackIcon aria-hidden="true" /></span>Operaciones</dt><dd><AnimatedFigure value={metrics.totalOperations} play={playFigures} format={wholeNumber} /></dd></div>
            <div><dt><span className="jjx-tile"><CheckCircleIcon aria-hidden="true" /></span>Cerradas</dt><dd><AnimatedFigure value={metrics.closedSales} play={playFigures} format={wholeNumber} /></dd></div>
            <div><dt><RateRing value={metrics.closedSales ? metrics.successRate : 0} />Tasa de éxito</dt><dd>{metrics.closedSales ? <AnimatedFigure value={metrics.successRate} play={playFigures} format={(shown) => shown.toFixed(1).replace(".", ",") + " %"} /> : "—"}</dd></div>
          </dl>
          <details className="jjx-more">
            <summary>Cómo se calculan estas cifras</summary>
            <ul>
              <li><strong>Beneficio:</strong> cada moneda por separado. En fiat se calcula por FIFO; en cripto, según el resultado neto de su sesión.</li>
              <li><strong>Cerradas:</strong> ventas cubiertas y ciclos cripto completados. Excluye ventas parciales y ciclos sin recompra.</li>
              <li><strong>Tasa de éxito:</strong> {metrics.closedSales ? `${metrics.winningSales || 0} de ${metrics.closedSales} operaciones cerradas con resultado positivo. No representa una garantía futura.` : "se calculará al cerrar ventas cubiertas o completar ciclos cripto."}</li>
            </ul>
          </details>
        </section>

        <div className="dashboard-main">
          <div className="dashboard-lead">
          {Object.keys(salesByCurrency).length > 0 && <ProfitChart salesByCurrency={salesByCurrency} undated={undatedSales} />}
          {metrics.totalOperations > 0 ? (
            <section className="jjx-panel dashboard-recent" aria-labelledby="dashboard-recent-heading">
              <header className="dashboard-block-head">
                <h2 id="dashboard-recent-heading"><ClockIcon aria-hidden="true" />Últimas operaciones</h2>
                <button type="button" className="jjx-link" onClick={onOpenHistory}>Ver historial <ArrowRightIcon aria-hidden="true" /></button>
              </header>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Plataforma</th>
                    <th scope="col">Cantidad</th>
                    <th scope="col">Tasa</th>
                    <th scope="col">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOperations.map((operation) => (
                    <tr key={operation.id}>
                      <td className="is-date is-soft">{operation.date ? recentDate.format(operation.date) : "Sin fecha"}</td>
                      <td className="is-kind"><span className={"history-kind" + (operation.operation_type === "Venta" ? " is-sale" : "")}>{operation.operation_type || "—"}</span></td>
                      <td className="is-exchange"><ExchangeName name={operation.exchange} /></td>
                      <td className="is-qty is-strong">{formatPrecise(operation.crypto_amount)} {operation.crypto || ""}</td>
                      <td className="is-rate">{formatPrecise(operation.exchange_rate)}</td>
                      <td className="is-fiat is-strong">{operation.fiat ? formatAmount(operation.fiat_amount, operation.fiat) : formatPrecise(operation.fiat_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : (
            <section className="jjx-panel dashboard-start" aria-labelledby="dashboard-start-heading">
              <h2 id="dashboard-start-heading">Empieza tu registro</h2>
              <ol className="dashboard-steps">
                <li><span className="jjx-tile"><DocumentTextIcon aria-hidden="true" /></span><strong>Registra primero las compras</strong><p>Guarda la cantidad recibida, el coste y las comisiones.</p></li>
                <li><span className="jjx-tile"><CalculatorIcon aria-hidden="true" /></span><strong>Introduce ventas con sus datos reales</strong><p>Usa la moneda de cotización correcta y la fecha de la operación.</p></li>
                <li><span className="jjx-tile"><DocumentArrowDownIcon aria-hidden="true" /></span><strong>Revisa y exporta el historial</strong><p>Comprueba los filtros y conserva una copia de tus registros.</p></li>
              </ol>
            </section>
          )}

          </div>

          <div className="dashboard-aside">
            <section className="jjx-panel dashboard-arbitrages" aria-labelledby="dashboard-arbitrages-heading">
              <header className="dashboard-block-head">
                <h2 id="dashboard-arbitrages-heading"><BoltIcon aria-hidden="true" />Arbitrajes en curso{activeArbitrages.length > 0 && <small>{activeArbitrages.length}</small>}</h2>
                {activeArbitrages.length > 0 && <button type="button" className="jjx-link" onClick={() => onOpenArbitrages()}>Ver todos</button>}
              </header>
              {activeArbitrages.length > 0 ? (
                <ul>
                  {activeArbitrages.slice(0, ARBITRAGE_LIMIT).map((session) => (
                    <li key={session.id}>
                      <button type="button" onClick={() => onOpenArbitrages(session.id)}>
                        <CoinPair fiat={session.fiat} crypto={session.crypto} />
                        <span><strong>{session.name}</strong><small>{session.fiat || "EUR"} / {session.crypto || "USDT"}</small></span>
                        <span>
                          <strong className={session.result.profit > 0 ? "jjx-gain" : session.result.profit < 0 ? "jjx-loss" : ""}>{formatAmount(session.result.profit, session.result.baseCurrency)}</strong>
                          {Number.isFinite(session.result.roi) && Number(session.initialCapital) > 0 && <small>ROI {session.result.roi.toFixed(2).replace(".", ",")} %</small>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="dashboard-arbitrages-empty">
                  <p>Agrupa las compras y ventas de un mismo par y verás aquí su resultado.</p>
                  <button type="button" className="jjx-btn jjx-btn-secondary" onClick={() => onOpenArbitrages()}>Crear arbitraje</button>
                </div>
              )}
            </section>

            <section className="jjx-panel dashboard-side" aria-labelledby="dashboard-exchanges-promo-heading">
              <h2 id="dashboard-exchanges-promo-heading">
                <PlugsIcon aria-hidden="true" />
                {bothExchangesConnected
                  ? "Binance y Bybit están conectadas."
                  : connectedExchangeCount === 1 ? "Ya tienes una conexión activa." : "Conecta Binance y Bybit."}
              </h2>
              <p>
                {exchangeConnections.loading
                  ? "Comprobando conexiones…"
                  : exchangeConnections.error
                    ? "No se pudo verificar el estado de las APIs."
                    : connectedExchangeCount === 1
                      ? "1 de 2 exchanges conectado"
                      : bothExchangesConnected ? "2 de 2 exchanges conectados" : "Tus órdenes P2P completadas se importan solas."}
              </p>
              <ul className="dashboard-exchanges-provider-list" aria-label="Estado de las conexiones P2P">
                {[["binance", "BN", "Binance P2P"], ["bybit", "BY", "Bybit P2P"]].map(([key, monogram, name]) => (
                  <li key={key} className={"dashboard-exchanges-provider dashboard-exchanges-provider-" + key}>
                    <b aria-hidden="true">{monogram}</b>
                    <span>{name}</span>
                    {exchangeConnectionsKnown && (
                      <small className={"jjx-stamp " + (exchangeConnections[key] ? "jjx-stamp-gain" : "jjx-stamp-muted")}>
                        {exchangeConnections[key] && <LiveDot />}
                        {exchangeConnections[key] ? "Conectado" : "Pendiente"}
                      </small>
                    )}
                  </li>
                ))}
              </ul>
              {bothExchangesConnected && (
                <div className="dashboard-exchanges-connected-state" role="status">
                  <strong>Ambas conexiones activas</strong>
                  <span>Importación automática habilitada.</span>
                </div>
              )}
              {!exchangeConnections.loading && !bothExchangesConnected && (
                <button type="button" className="jjx-btn jjx-btn-secondary" onClick={() => onOpenProfile("connections")}>
                  {connectedExchangeCount === 1 ? "Completar configuración" : "Configurar conexiones"}
                </button>
              )}
              <p className="dashboard-side-note"><ShieldCheckIcon aria-hidden="true" /> API de solo lectura, sin acceso a tus fondos</p>
            </section>

            {hasActivePro === false && (
              <section className="jjx-panel dashboard-side dashboard-pro" aria-labelledby="dashboard-pro-promo-heading">
                <Coin3D symbol="₮" />
                <h2 id="dashboard-pro-promo-heading"><CrownIcon aria-hidden="true" />JJXCAPITAL Pro</h2>
                <p>Arbitrajes ilimitados, movimientos y exportaciones sin tope.</p>
                <div className="dashboard-pro-price"><strong>15 USDT</strong><span>por 30 días</span></div>
                <p>{paymentsPaused ? "Disponible al terminar la beta gratuita." : "Se activa al confirmar el pago."}</p>
                <button type="button" className="jjx-btn jjx-btn-secondary" onClick={() => onOpenProfile("plan")}>Ver plan Pro</button>
              </section>
            )}
          </div>
        </div>

        <footer className="jjx-disclaimer">
          <ShieldCheckIcon aria-hidden="true" />
          <p>JJXCAPITAL organiza operaciones manuales y órdenes sincronizadas desde Binance P2P y Bybit P2P. Los simuladores son estimaciones; las APIs solo consultan el historial y no ejecutan órdenes ni retiran fondos.</p>
        </footer>
      </div>
    </div>
  );
};

export default Dashboard;
