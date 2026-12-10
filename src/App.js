import React, { useEffect, useState } from "react";
import { firebaseEnvironmentStatus } from "./firebase";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import AuthForms from "./components/AuthForms";
import NavigationBar from "./components/NavigationBar";
import Dashboard from "./components/Dashboard";
import UnifiedSimulator from "./components/UnifiedSimulator";
import ArbitrageSessions from "./components/ArbitrageSessions";
import Operations from "./components/Operations";
import History from "./components/History";
import Profile from "./components/Profile";
import SectionErrorBoundary from "./components/SectionErrorBoundary";
import BinanceP2PAutoSync from "./components/BinanceP2PAutoSync";
import {
  ArrowRightIcon,
  ArrowDownTrayIcon,
  CalculatorIcon,
  CheckIcon,
  ShieldCheckIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import "./App.css";

// Illustrative content for the landing. None of it is real account data.
const sampleReceiptRows = [
  ["Exchange", "Binance P2P"],
  ["Tipo", "Venta"],
  ["Cantidad", "250,00 USDT"],
  ["Precio", "1,021 EUR"],
  ["Total recibido", "255,25 EUR"],
  ["Comisión", "0,00 EUR"],
  ["Arbitraje", "USDT · EUR"],
];

const permissions = [
  ["Consultar órdenes P2P completadas", true],
  ["Crear o modificar órdenes", false],
  ["Liberar activos", false],
  ["Realizar pagos", false],
  ["Retirar fondos", false],
];

const features = [
  {
    title: "Operaciones bajo control",
    description: "Importa automáticamente órdenes P2P completadas de Binance y Bybit, y organiza también tus operaciones manuales.",
    tag: "Binance + Bybit P2P",
  },
  {
    title: "Resultados comprensibles",
    description: "Consulta el beneficio realizado por moneda y separa los importes en USD, USDT, EUR y otras divisas.",
    tag: "Cálculo FIFO",
  },
  {
    title: "Simula antes de actuar",
    description: "Evalúa operaciones P2P y escenarios de arbitraje con sus comisiones, sin ejecutar órdenes.",
    tag: "Simulación",
  },
  {
    title: "Historial exportable",
    description: "Busca, filtra y descarga tus registros para revisarlos o analizarlos en una hoja de cálculo.",
    tag: "Exportación Excel",
  },
];

const sampleProfit = [
  ["EUR", "+412,30", "gain"],
  ["USDT", "+18,40", "gain"],
  ["USD", "−2,10", "loss"],
];

const BrandLockup = ({ footer = false }) => (
  <a className={"landing-brand" + (footer ? " landing-brand-footer" : "")} href="#inicio" aria-label={footer ? "Volver al inicio de JJXCAPITAL" : "JJXCAPITAL, inicio"}>
    <img src={`${process.env.PUBLIC_URL}/jjxcapital-mark.svg`} alt="" aria-hidden="true" />
    <span>JJXCAPITAL</span>
  </a>
);

const MainApp = () => {
  const { user } = useAuth();
  const [showAuth, setShowAuth] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [theme, setTheme] = useState(() => {
    try { return window.localStorage.getItem("jjx-theme") || "dark"; }
    catch { return "dark"; }
  });

  useEffect(() => {
    document.documentElement.dataset.jjxTheme = theme;
    try { window.localStorage.setItem("jjx-theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setActiveTab("dashboard");
      return;
    }

    // Google can authenticate before its popup handler finishes. Close the
    // auth dialog from the confirmed Firebase session as a reliable fallback.
    setShowAuth(null);
  }, [user?.uid]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  };

  const openAuth = (mode) => setShowAuth(mode);
  const closeAuth = () => setShowAuth(null);

  if (!user) {
    return (
      <div className="jjx-landing">
        <header className={`landing-header ${scrolled ? "is-scrolled" : ""}`}>
          <div className="landing-header-inner">
            <BrandLockup />
            <div className="landing-header-actions">
              <button className="jjx-btn jjx-btn-ghost" type="button" onClick={() => openAuth("login")}>
                Iniciar sesión
              </button>
              <button className="jjx-btn jjx-btn-primary landing-header-cta" type="button" onClick={() => openAuth("register")}>
                Crear cuenta
              </button>
            </div>
          </div>
        </header>

        <main id="inicio" className="landing-main">
          <section className="landing-hero" aria-labelledby="landing-title">
            <div className="landing-hero-copy">
              <h1 id="landing-title">
                Binance + Bybit.
                <span>Cada orden P2P, con su comprobante.</span>
              </h1>
              <p className="landing-lead">
                Conecta Binance P2P y Bybit P2P con APIs de solo lectura. JJXCAPITAL importa automáticamente las órdenes completadas desde el momento de conexión y las organiza junto a tus sesiones de arbitraje.
              </p>

              <div className="landing-hero-actions">
                <button
                  className="jjx-btn jjx-btn-primary jjx-btn-lg"
                  type="button"
                  onClick={() => openAuth("register")}
                  aria-label="Crear una cuenta gratis"
                >
                  Crear cuenta gratis
                  <ArrowRightIcon aria-hidden="true" />
                </button>
                <button className="jjx-btn jjx-btn-secondary jjx-btn-lg" type="button" onClick={() => openAuth("login")}>
                  Ya tengo una cuenta
                </button>
              </div>

              <ul className="landing-assurances" aria-label="Garantías de la conexión">
                <li><CheckIcon aria-hidden="true" /> APIs de solo lectura</li>
                <li><CheckIcon aria-hidden="true" /> Importación automática</li>
                <li><CheckIcon aria-hidden="true" /> Beneficio por moneda</li>
              </ul>
            </div>

            <figure className="landing-receipt-stage" aria-label="Ejemplo ilustrativo de una orden P2P importada">
              <div className="landing-receipt-slot" aria-hidden="true" />
              <div className="jjx-receipt landing-receipt">
                <div className="jjx-receipt-head">
                  <img src={`${process.env.PUBLIC_URL}/jjxcapital-mark.svg`} alt="" aria-hidden="true" />
                  <div>
                    <strong>Comprobante de importación</strong>
                    <span className="jjx-mono">REF BN-P2P-0042-7781</span>
                  </div>
                </div>
                <dl className="jjx-leaders">
                  {sampleReceiptRows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="jjx-receipt-total">
                  <span>Estado</span>
                  <strong>Completada</strong>
                </div>
                <span className="jjx-stamp landing-receipt-stamp">Solo lectura</span>
              </div>
              <figcaption>Ejemplo ilustrativo. No representa datos de una cuenta real.</figcaption>
            </figure>
          </section>

          <section className="landing-section landing-permissions" aria-labelledby="landing-exchanges-title">
            <div className="landing-section-copy">
              <h2 id="landing-exchanges-title">Tus exchanges, en automático. Tus fondos, fuera de alcance.</h2>
              <p>
                Conecta Binance y/o Bybit mediante APIs limitadas a consulta. JJXCAPITAL comprueba las órdenes P2P completadas y las incorpora a tu historial desde el momento en que conectas cada API.
              </p>
              <ul className="landing-checklist">
                <li><CheckIcon aria-hidden="true" /><span>Importación automática de nuevas órdenes P2P completadas de Binance y Bybit.</span></li>
                <li><CheckIcon aria-hidden="true" /><span>Permisos de solo lectura: la API no puede crear órdenes, realizar pagos ni liberar activos.</span></li>
                <li><CheckIcon aria-hidden="true" /><span>Las operaciones quedan organizadas en tu historial y pueden vincularse a sesiones compatibles.</span></li>
              </ul>
              <button className="jjx-btn jjx-btn-secondary" type="button" onClick={() => openAuth("register")}>
                Crear cuenta y conectar <ArrowRightIcon aria-hidden="true" />
              </button>
            </div>

            <div className="jjx-receipt landing-permission-slip">
              <div className="landing-slip-ref jjx-mono">INTEGRACIONES BINANCE + BYBIT P2P</div>
              <table>
                <caption className="sr-only">Permisos de las APIs conectadas</caption>
                <thead>
                  <tr>
                    <th scope="col">Permiso de la API</th>
                    <th scope="col">Binance</th>
                    <th scope="col">Bybit</th>
                  </tr>
                </thead>
                <tbody>
                  {permissions.map(([label, allowed]) => (
                    <tr key={label} className={allowed ? "is-allowed" : "is-denied"}>
                      <th scope="row">{label}</th>
                      {["Binance", "Bybit"].map((exchange) => (
                        <td key={exchange}>
                          {allowed
                            ? <CheckIcon aria-label="Permitido" />
                            : <XMarkIcon aria-label="No permitido" />}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="landing-slip-foot"><ShieldCheckIcon aria-hidden="true" /> La importación comienza al conectar cada API en tu perfil.</p>
            </div>
          </section>

          <section className="landing-section landing-currencies" aria-labelledby="landing-currencies-title">
            <div className="jjx-receipt landing-profit-slip" aria-label="Ejemplo ilustrativo de beneficio por moneda">
              <div className="landing-slip-ref jjx-mono">BENEFICIO REALIZADO · FIFO</div>
              <ul>
                {sampleProfit.map(([currency, amount, tone]) => (
                  <li key={currency}>
                    <span className="jjx-currency" data-currency={currency}>{currency}</span>
                    <span className="jjx-leader-fill" aria-hidden="true" />
                    <strong className={"jjx-mono jjx-" + tone}>{amount} {currency}</strong>
                  </li>
                ))}
              </ul>
              <p className="landing-slip-note">Ejemplo ilustrativo · cada divisa por separado</p>
            </div>
            <div className="landing-section-copy">
              <h2 id="landing-currencies-title">USD, USDT y EUR no se mezclan como si fueran la misma moneda.</h2>
              <p>
                El beneficio realizado se calcula por moneda con el método FIFO. Cada importe conserva su divisa, para que sepas cuánto ganas de verdad en cada una.
              </p>
              <dl className="landing-principles">
                <div><dt>Claridad financiera</dt><dd>Cada resultado en su propia unidad de cuenta, fiat o cripto.</dd></div>
                <div><dt>Decisiones informadas</dt><dd>Simula resultados y revisa las comisiones antes de sacar conclusiones.</dd></div>
                <div><dt>Control de tus datos</dt><dd>Consulta tus registros y exporta el historial cuando lo necesites.</dd></div>
              </dl>
            </div>
          </section>

          <section className="landing-section landing-features" id="funciones" aria-labelledby="landing-features-title">
            <div className="landing-features-head">
              <h2 id="landing-features-title">Todo lo esencial, bien organizado.</h2>
              <p>Herramientas para organizar operaciones manuales y órdenes P2P sincronizadas, revisar resultados y simular escenarios con claridad.</p>
            </div>
            <ul className="landing-feature-list">
              {features.map((feature) => (
                <li key={feature.title}>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  <span className="jjx-mono">{feature.tag}</span>
                </li>
              ))}
            </ul>
            <div className="landing-feature-strip">
              <span><CalculatorIcon aria-hidden="true" /> Simuladores P2P y de arbitraje</span>
              <span><ArrowDownTrayIcon aria-hidden="true" /> Exportación a Excel</span>
              <span><ShieldCheckIcon aria-hidden="true" /> Sin acceso a tus fondos</span>
            </div>
          </section>

          <section className="landing-cta" aria-labelledby="landing-cta-title">
            <h2 id="landing-cta-title">Todo empieza con un buen registro.</h2>
            <p>Crea tu cuenta y organiza tus operaciones desde un espacio de trabajo claro y accesible.</p>
            <div className="landing-cta-actions">
              <button className="jjx-btn jjx-btn-primary jjx-btn-lg" type="button" onClick={() => openAuth("register")}>
                Crear cuenta gratis <ArrowRightIcon aria-hidden="true" />
              </button>
              <span className="jjx-mono">Plan Pro opcional · 15 USDT / 30 días</span>
            </div>
            <p className="landing-cta-note">Las conexiones de Binance y Bybit solo consultan historial; nunca ejecutan órdenes ni retiran fondos.</p>
          </section>
        </main>

        <footer className="landing-footer">
          <div className="landing-footer-inner">
            <BrandLockup footer />
            <p>Herramienta de organización y simulación financiera. No constituye asesoramiento de inversión.</p>
            <a href="mailto:soportejjxcapital@gmail.com">Contactar con soporte</a>
          </div>
        </footer>

        {showAuth && (
          <AuthForms
            mode={showAuth}
            onClose={closeAuth}
            onSwitchMode={(newMode) => setShowAuth(newMode)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="app-content">
        <SectionErrorBoundary key={activeTab} onReturn={() => handleTabChange("dashboard")}>
          {activeTab === "dashboard" && (
            <Dashboard
              theme={theme}
              onToggleTheme={() => setTheme((current) => current === "dark" ? "light" : "dark")}
              onOpenProfile={() => handleTabChange("profile")}
              onOpenOperations={() => handleTabChange("operations")}
              onOpenHistory={() => handleTabChange("history")}
              onOpenArbitrages={() => handleTabChange("sessions")}
            />
          )}
          {activeTab === "simulator" && <UnifiedSimulator />}
          {activeTab === "sessions" && <ArbitrageSessions onOpenOperations={(sessionId) => {
            setSelectedSessionId(sessionId);
            handleTabChange("operations");
          }} />}
          {activeTab === "operations" && <Operations initialSessionId={selectedSessionId} onOpenArbitrages={() => handleTabChange("sessions")} />}
          {activeTab === "history" && <History />}
          {activeTab === "profile" && <Profile />}
        </SectionErrorBoundary>
      </main>
      <NavigationBar activeTab={activeTab} onTabChange={handleTabChange} />
      <BinanceP2PAutoSync />
      {showAuth && (
        <AuthForms
          mode={showAuth}
          onClose={closeAuth}
          onSwitchMode={(newMode) => setShowAuth(newMode)}
        />
      )}
    </div>
  );
};

function FirebasePreviewSetupNotice() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-12 text-slate-100">
      <section className="w-full max-w-2xl rounded-3xl border border-amber-300/20 bg-slate-900/90 p-7 shadow-2xl sm:p-10" role="alert">
        <div className="mb-5 inline-flex rounded-full border border-amber-300/20 bg-amber-300/[0.06] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-200">
          Entorno de pruebas protegido
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">JJXCAPITAL Preview aún no está conectado</h1>
        <p className="mt-4 text-sm leading-7 text-slate-300">
          Para proteger tus datos, esta versión no utiliza el proyecto Firebase de Producción. El acceso permanecerá bloqueado hasta configurar un proyecto Firebase independiente para pruebas.
        </p>
        {firebaseEnvironmentStatus.reason === "production-project-rejected" ? (
          <p className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-4 text-sm leading-6 text-rose-100">
            Se ha detectado el identificador del proyecto de Producción. La aplicación lo ha rechazado y no intentará conectarse.
          </p>
        ) : (
          <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm font-semibold text-white">Configuración pendiente</p>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Faltan los datos públicos de la aplicación web Firebase de Preview. No introduzcas aquí las credenciales de Producción.
            </p>
            {firebaseEnvironmentStatus.missingFields.length > 0 && (
              <p className="mt-3 break-words font-mono text-xs leading-6 text-slate-500">
                Campos pendientes: {firebaseEnvironmentStatus.missingFields.join(", ")}
              </p>
            )}
          </div>
        )}
        <p className="mt-6 text-xs leading-6 text-slate-500">
          Producción continúa funcionando de forma independiente. Esta pantalla no modifica ni elimina información.
        </p>
      </section>
    </main>
  );
}

function App() {
  if (!firebaseEnvironmentStatus.ready) return <FirebasePreviewSetupNotice />;

  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}

export default App;
