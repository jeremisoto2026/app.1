import React, { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { calculateDashboardSummaryMetrics } from "../utils/financialCalculations";
import { isProSubscriptionActive } from "../utils/planLimits";
import { formatCurrencyAmount } from "../utils/numberFormatting";
import { loadBybitPreviewOperations } from "../utils/bybitP2POperations";
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ArrowTrendingUpIcon,
  ChartBarSquareIcon,
  CheckCircleIcon,
  ClockIcon,
  BoltIcon,
  CurrencyDollarIcon,
  DocumentPlusIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  SunIcon,
  ExclamationTriangleIcon,
  MoonIcon,
} from "@heroicons/react/24/outline";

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
  const [activeArbitrages, setActiveArbitrages] = useState(0);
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

  const exchangeConnectionsKnown = !exchangeConnections.loading && !exchangeConnections.error;
  const connectedExchangeCount = [exchangeConnections.binance, exchangeConnections.bybit]
    .filter(Boolean).length;
  const bothExchangesConnected = exchangeConnectionsKnown && connectedExchangeCount === 2;

  useEffect(() => {
    let cancelled = false;

    const fetchDashboard = async () => {
      if (!user) {
        setMetrics(emptyMetrics);
        setActiveArbitrages(0);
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
        let activeCount = 0;
        let sessions = [];
        try {
          const sessionsSnapshot = await getDocs(collection(db, "users", user.uid, "sessions"));
          sessions = sessionsSnapshot.docs.map((sessionDoc) => ({
            id: sessionDoc.id,
            ...sessionDoc.data(),
          }));
          activeCount = sessions.filter((session) => session.status === "active").length;
        } catch (sessionsError) {
          // Keep operation-level figures available if session access is denied.
          console.warn("No se pudieron cargar los arbitrajes del resumen:", sessionsError);
          if (!cancelled) setSessionsWarning("No se pudieron cargar los arbitrajes. Las métricas de operaciones siguen visibles, pero los resultados de sesiones iniciadas en cripto y el contador de arbitrajes pueden estar incompletos. Comprueba las reglas de Firestore.");
        }
        const calculated = calculateDashboardSummaryMetrics(operations, sessions);
        if (!cancelled) {
          setMetrics(calculated);
          setActiveArbitrages(activeCount);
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
  const monthlyScale = Math.max(1, ...monthlyEntries.map(([, amount]) => Math.abs(amount)));

  const formatAmount = (amount, currency) => `${formatCurrencyAmount(amount, currency)} ${currency}`;

  if (loading) {
    return (
      <div className="jjx-screen dashboard-page">
        <div className="dashboard-container">
          <div className="jjx-state" role="status" aria-live="polite">
            <span className="jjx-spinner" aria-hidden="true" />
            <strong>Preparando tu resumen</strong>
            <p>Estamos cargando tus operaciones guardadas.</p>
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

  const firstName = user?.displayName ? user.displayName.split(" ")[0] : "";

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
            <img src={`${process.env.PUBLIC_URL}/jjxcapital-mark.svg`} alt="" />
            <strong>JJXCAPITAL</strong>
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
              onClick={onOpenProfile}
              aria-label="Abrir perfil y configuración de cuenta"
            >
              {user?.photoURL
                ? <img src={user.photoURL} alt="" className="dashboard-avatar" />
                : <UserCircleIcon aria-hidden="true" />}
              <span>Mi perfil</span>
            </button>
          </div>
        </header>

        <section className="dashboard-welcome">
          <div>
            <h1>{firstName ? `Hola, ${firstName}.` : "Tu actividad, bajo control."}</h1>
            <p>
              {firstName
                ? "Aquí tienes el estado de tus operaciones."
                : "Consulta tus registros y resultados desde un solo lugar."}
            </p>
          </div>
          <div className="dashboard-welcome-actions">
            <button type="button" className="jjx-btn jjx-btn-primary" onClick={onOpenOperations}>
              <DocumentPlusIcon aria-hidden="true" /> Registrar operación
            </button>
            <button type="button" className="jjx-btn jjx-btn-secondary" onClick={onOpenHistory}>
              Ver historial <ArrowRightIcon aria-hidden="true" />
            </button>
          </div>
        </section>

        <section className="dashboard-summary" aria-label="Indicadores principales">
          <article className="jjx-receipt dashboard-profit">
            <header className="jjx-receipt-head">
              <span className="jjx-receipt-icon" aria-hidden="true"><CurrencyDollarIcon /></span>
              <div>
                <strong>Beneficio realizado</strong>
                <span>Por unidad de cuenta: fiat o cripto</span>
              </div>
            </header>
            {profitEntries.length ? (
              <ul className="dashboard-profit-list">
                {profitEntries.map(([currency, amount]) => (
                  <li key={currency}>
                    <span className="jjx-currency" data-currency={currency}>{currency}</span>
                    <span className="jjx-leader-fill" aria-hidden="true" />
                    <strong className={"jjx-amount " + (amount > 0 ? "jjx-gain" : amount < 0 ? "jjx-loss" : "")}>
                      {formatAmount(amount, currency)}
                    </strong>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="dashboard-profit-empty">
                <strong>Sin datos suficientes</strong>
                <p>El beneficio aparecerá cuando cierres ventas con su coste de compra.</p>
              </div>
            )}
            <footer className="jjx-receipt-foot">
              <ShieldCheckIcon aria-hidden="true" />
              <span>Fiat por FIFO; cripto según el resultado neto de su sesión</span>
            </footer>
          </article>

          <dl className="dashboard-ledger">
            <div className="dashboard-ledger-row">
              <dt>
                <span><ChartBarSquareIcon aria-hidden="true" /> Operaciones registradas</span>
                <small>Compras y ventas guardadas</small>
              </dt>
              <dd className="jjx-mono">{metrics.totalOperations}</dd>
            </div>
            <div className="dashboard-ledger-row">
              <dt>
                <span><CheckCircleIcon aria-hidden="true" /> Operaciones cerradas</span>
                <small>Ventas cubiertas y ciclos cripto completados. Excluye ventas parciales y ciclos sin recompra.</small>
              </dt>
              <dd className="jjx-mono">{metrics.closedSales}</dd>
            </div>
            <div className="dashboard-ledger-row">
              <dt>
                <span><ArrowTrendingUpIcon aria-hidden="true" /> Tasa de éxito</span>
                <small>{metrics.closedSales ? `${metrics.winningSales || 0} operaciones cerradas con resultado positivo. No representa una garantía futura.` : "Se calculará al cerrar ventas cubiertas o completar ciclos cripto"}</small>
              </dt>
              <dd className="jjx-mono">{metrics.closedSales ? `${metrics.successRate.toFixed(1)}%` : "—"}</dd>
            </div>
            <div className="dashboard-ledger-row">
              <dt>
                <span><BoltIcon aria-hidden="true" /> Arbitrajes en curso</span>
                <small>Espacios de trabajo aún abiertos</small>
                <button type="button" className="jjx-link dashboard-ledger-link" onClick={onOpenArbitrages}>Gestionar arbitrajes <ArrowRightIcon aria-hidden="true" /></button>
              </dt>
              <dd className="jjx-mono">{activeArbitrages}</dd>
            </div>
          </dl>
        </section>

        <section className="dashboard-exchanges" aria-labelledby="dashboard-exchanges-promo-heading">
          <div className="dashboard-exchanges-main">
            <h2 id="dashboard-exchanges-promo-heading">
              {bothExchangesConnected
                ? <>Binance y Bybit están conectadas. <span>Tu historial P2P se actualiza automáticamente.</span></>
                : connectedExchangeCount === 1
                  ? <>Ya tienes una conexión activa. <span>Completa tu configuración P2P.</span></>
                  : <>Conecta Binance y Bybit. <span>Tu historial se actualiza automáticamente.</span></>}
            </h2>
            <p>
              {bothExchangesConnected
                ? "Las dos APIs están vinculadas en modo de solo lectura. Tus órdenes P2P completadas se incorporan automáticamente a tus operaciones."
                : connectedExchangeCount === 1
                  ? "Una de tus APIs ya está funcionando en modo de solo lectura. Conecta el otro exchange para centralizar tus órdenes P2P completadas en JJXCAPITAL."
                  : "Vincula una o ambas APIs en modo de solo lectura. JJXCAPITAL importa las órdenes P2P completadas desde el momento de conexión y las organiza en tus operaciones."}
            </p>
          </div>

          <ul className="dashboard-exchanges-provider-list" aria-label="Estado de las conexiones P2P">
            {[["binance", "BN", "Binance P2P"], ["bybit", "BY", "Bybit P2P"]].map(([key, monogram, name]) => (
              <li key={key} className={"dashboard-exchanges-provider dashboard-exchanges-provider-" + key}>
                <b aria-hidden="true">{monogram}</b>
                <span>{name}</span>
                {exchangeConnectionsKnown && (
                  <small className={"jjx-stamp " + (exchangeConnections[key] ? "jjx-stamp-gain" : "jjx-stamp-muted")}>
                    {exchangeConnections[key] ? "Conectado" : "Pendiente"}
                  </small>
                )}
              </li>
            ))}
            <li className="dashboard-exchanges-readonly"><ShieldCheckIcon aria-hidden="true" /> API de solo lectura</li>
          </ul>

          <div className={"dashboard-exchanges-action" + (bothExchangesConnected ? " is-connected" : "")}>
            {exchangeConnections.loading ? (
              <div className="dashboard-exchanges-checking" role="status"><span className="jjx-spinner" aria-hidden="true" /> Comprobando conexiones…</div>
            ) : bothExchangesConnected ? (
              <div className="dashboard-exchanges-connected-state" role="status">
                <strong><CheckCircleIcon aria-hidden="true" /> Ambas conexiones activas</strong>
                <span className="jjx-mono">2 de 2 exchanges conectados</span>
                <small>Importación automática habilitada. Sin permisos para operar ni retirar fondos.</small>
              </div>
            ) : (
              <>
                <span className="dashboard-exchanges-count">
                  {exchangeConnections.error
                    ? "No se pudo verificar el estado de las APIs."
                    : connectedExchangeCount === 1
                      ? "1 de 2 exchanges conectado"
                      : "Sin permisos para operar ni retirar fondos"}
                </span>
                <button type="button" className="jjx-btn jjx-btn-primary" onClick={onOpenProfile}>
                  {connectedExchangeCount === 1 ? "Completar configuración" : "Configurar conexiones"} <ArrowRightIcon aria-hidden="true" />
                </button>
                <small>
                  {exchangeConnections.error
                    ? "Consulta o configura tus conexiones desde Mi perfil."
                    : connectedExchangeCount === 1
                      ? "Conecta el exchange pendiente desde Mi perfil."
                      : "Gestiona ambas conexiones desde Mi perfil."}
                </small>
              </>
            )}
          </div>
        </section>

        {hasActivePro === false && (
          <section className="dashboard-pro" aria-labelledby="dashboard-pro-promo-heading">
            <div className="dashboard-pro-main">
              <span className="jjx-stamp">JJXCAPITAL PRO</span>
              <h2 id="dashboard-pro-promo-heading">Tus análisis, sin límites de uso</h2>
              <p>Amplía tu espacio de trabajo y gestiona más arbitrajes desde una sola cuenta.</p>
              <ul className="dashboard-pro-benefits">
                <li><BoltIcon aria-hidden="true" /> Arbitrajes ilimitados</li>
                <li><ChartBarSquareIcon aria-hidden="true" /> Movimientos ilimitados</li>
                <li><ArrowDownTrayIcon aria-hidden="true" /> Exportaciones ilimitadas</li>
              </ul>
            </div>
            <div className="dashboard-pro-offer">
              <div className="dashboard-pro-price">
                <strong className="jjx-mono">15 USDT</strong>
                <span>por 30 días</span>
              </div>
              <button type="button" className="jjx-btn jjx-btn-primary" onClick={onOpenProfile}>
                Ver plan Pro <ArrowRightIcon aria-hidden="true" />
              </button>
              <small>Se activa al confirmar el pago.</small>
            </div>
          </section>
        )}

        <section className="dashboard-lower-grid">
          <article className="jjx-panel dashboard-panel">
            <header className="jjx-panel-head">
              <div>
                <h2>Últimos 30 días</h2>
                <p>Beneficio realizado, agrupado por moneda.</p>
              </div>
              <ArrowTrendingUpIcon className="jjx-panel-head-icon" aria-hidden="true" />
            </header>

            {monthlyEntries.length ? (
              <ul className="monthly-profit-list">
                {monthlyEntries.map(([currency, amount]) => (
                  <li className="monthly-profit-row" key={currency}>
                    <div className="monthly-profit-label">
                      <span className="jjx-currency" data-currency={currency}>{currency}</span>
                      <strong className={"jjx-amount " + (amount > 0 ? "jjx-gain" : amount < 0 ? "jjx-loss" : "")}>
                        {formatAmount(amount, currency)}
                      </strong>
                    </div>
                    <div className="monthly-profit-track" aria-label={`Magnitud relativa del resultado en ${currency}`}>
                      <span
                        className={amount < 0 ? "monthly-profit-bar is-negative" : "monthly-profit-bar"}
                        style={{ width: `${Math.max(3, Math.abs(amount) / monthlyScale * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="jjx-empty">
                <ClockIcon aria-hidden="true" />
                <strong>Aún no hay resultados recientes</strong>
                <p>Cuando registres compras y ventas con fechas y costes válidos, este espacio mostrará el beneficio calculado.</p>
                <button type="button" className="jjx-link" onClick={onOpenOperations}>
                  Registrar una operación <ArrowRightIcon aria-hidden="true" />
                </button>
              </div>
            )}
            <p className="jjx-panel-note">Cada moneda se muestra por separado; las magnitudes del gráfico no son comparables entre divisas.</p>
          </article>

          <article className="jjx-panel dashboard-panel">
            <header className="jjx-panel-head">
              <div>
                <h2>Un registro fiable empieza aquí</h2>
                <p>Pequeños pasos para que los cálculos tengan sentido.</p>
              </div>
              <ShieldCheckIcon className="jjx-panel-head-icon" aria-hidden="true" />
            </header>
            <ol className="dashboard-steps">
              <li><strong>Registra primero las compras</strong><p>Guarda la cantidad recibida, el coste y las comisiones.</p></li>
              <li><strong>Introduce ventas con sus datos reales</strong><p>Usa la moneda de cotización correcta y la fecha de la operación.</p></li>
              <li><strong>Revisa y exporta el historial</strong><p>Comprueba los filtros y conserva una copia de tus registros.</p></li>
            </ol>
            <button type="button" className="jjx-btn jjx-btn-secondary jjx-btn-block" onClick={onOpenHistory}>
              <ArrowDownTrayIcon aria-hidden="true" /> Abrir historial y exportación
            </button>
          </article>
        </section>

        <footer className="jjx-disclaimer">
          <ShieldCheckIcon aria-hidden="true" />
          <p>JJXCAPITAL organiza operaciones manuales y órdenes sincronizadas desde Binance P2P y Bybit P2P. Los simuladores son estimaciones; las APIs solo consultan el historial y no ejecutan órdenes ni retiran fondos.</p>
        </footer>
      </div>
    </div>
  );
};

export default Dashboard;
