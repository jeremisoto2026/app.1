import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { firebaseEnvironmentStatus } from "./firebase";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import AuthForms from "./components/AuthForms";
import EmailVerificationNotice from "./components/EmailVerificationNotice";
import NavigationBar from "./components/NavigationBar";
import Dashboard from "./components/Dashboard";
import UnifiedSimulator from "./components/UnifiedSimulator";
import ArbitrageSessions from "./components/ArbitrageSessions";
import Operations from "./components/Operations";
import History from "./components/History";
import Profile from "./components/Profile";
import { prefersReducedMotion } from "./components/ui/motion";
import SectionErrorBoundary from "./components/SectionErrorBoundary";
import BinanceP2PAutoSync from "./components/BinanceP2PAutoSync";
import {
  ArrowRightIcon,
  ArrowPathIcon,
  BoltIcon,
  CalculatorIcon,
  ChartBarSquareIcon,
  CheckIcon,
  CoinsIcon,
  CrownIcon,
  DocumentArrowDownIcon,
  LockClosedIcon,
  PauseIcon,
  PlugsIcon,
  ResumeIcon,
  ShieldCheckIcon,
  StackIcon,
  TrendUpIcon,
  UserCircleIcon,
  XMarkIcon,
} from "./components/ui/icons";
import "./App.css";
import "./live.css";
import "./gold.css";
import { Coin3D, LiveDot, Spark } from "./components/ui/marks";
import BrandMark from "./components/BrandMark";
import { FeatureTicker, FeatureVisual, HeroPreview, ShieldVisual, StepVisual } from "./components/landing/Visuals";
import { Candles, GoldWave, Words } from "./components/landing/Gold";


const stats = [
  { icon: PlugsIcon, value: 2, label: "exchanges P2P conectables", suffix: "" },
  { icon: LockClosedIcon, value: 0, label: "permisos para mover tus fondos", suffix: "" },
  { icon: StackIcon, value: 300, label: "órdenes en el plan gratuito", suffix: "" },
  { icon: CrownIcon, value: 15, label: "USDT por 30 días de Plan Pro", suffix: "" },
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
    icon: ArrowPathIcon,
    visual: "import",
    title: "Importación automática",
    description: "Las órdenes P2P completadas de Binance y Bybit llegan solas a tu historial desde el momento en que conectas cada API.",
    wide: true,
  },
  {
    icon: CoinsIcon,
    visual: "currency",
    title: "Beneficio por moneda",
    description: "Cálculo FIFO que separa USD, USDT, EUR y el resto de divisas.",
  },
  {
    icon: CalculatorIcon,
    visual: "simulator",
    title: "Simula antes de actuar",
    description: "Evalúa operaciones P2P y rutas entre plataformas con sus comisiones, sin ejecutar órdenes.",
  },
  {
    icon: BoltIcon,
    visual: "arbitrage",
    title: "Sesiones de arbitraje",
    description: "Cada par de monedas en su propio espacio, con compras, ventas, saldo y resultado.",
  },
  {
    icon: DocumentArrowDownIcon,
    visual: "export",
    title: "Historial exportable",
    description: "Busca, filtra y descarga tus registros para revisarlos en una hoja de cálculo cuando lo necesites.",
  },
];

const steps = [
  [UserCircleIcon, "Crea tu cuenta", "Regístrate gratis con tu correo o con Google. No necesitas tarjeta."],
  [PlugsIcon, "Conecta tus APIs", "Añade Binance y/o Bybit con claves de solo lectura desde tu perfil."],
  [TrendUpIcon, "Revisa tus resultados", "Consulta el beneficio por moneda, tus arbitrajes y tu historial en un solo lugar."],
];

const sampleProfit = [
  ["EUR", "+412,30", "gain"],
  ["USDT", "+18,40", "gain"],
  ["USD", "−2,10", "loss"],
];

const BrandLockup = ({ footer = false }) => (
  <a className={"landing-brand" + (footer ? " landing-brand-footer" : "")} href="#inicio" aria-label={footer ? "Volver al inicio de JJXCAPITAL" : "JJXCAPITAL, inicio"}>
    <span className="landing-brand-mark">
      <BrandMark />
    </span>
    <span>JJX<span className="jjx-brand-dim">CAPITAL</span></span>
  </a>
);


// Counts up once the number scrolls into view. Renders the final value when
// the browser cannot observe visibility (tests, old browsers, reduced motion).
const CountUp = ({ value, duration = 1400 }) => {
  const ref = useRef(null);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof window.IntersectionObserver !== "function" || prefersReducedMotion() || value === 0) return undefined;
    setDisplay(0);
    let frame;
    const observer = new window.IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 4);
        setDisplay(Math.round(value * eased));
        if (progress < 1) frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [value, duration]);

  return <span ref={ref}>{display.toLocaleString("es-ES")}</span>;
};

// Reveals [data-reveal] blocks as they enter the viewport.
const useScrollReveal = (active) => {
  useEffect(() => {
    if (!active || typeof window.IntersectionObserver !== "function" || prefersReducedMotion()) return undefined;
    const root = document.documentElement;
    root.classList.add("jjx-reveal-ready");
    const observer = new window.IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.04, rootMargin: "0px 0px -2% 0px" });
    document.querySelectorAll("[data-reveal]").forEach((node) => observer.observe(node));
    return () => {
      observer.disconnect();
      root.classList.remove("jjx-reveal-ready");
    };
  }, [active]);
};

// Loops only run while they are on screen.
const useVisibleLoops = (active) => {
  useEffect(() => {
    if (!active || typeof window.IntersectionObserver !== "function") return undefined;
    const observer = new window.IntersectionObserver((entries) => {
      entries.forEach((entry) => entry.target.classList.toggle("is-playing", entry.isIntersecting));
    }, { rootMargin: "80px" });
    document.querySelectorAll("[data-loop]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [active]);
};

// A soft light follows the pointer over panels, and .jjx-tilt pieces lean towards
// it. CSS draws both from --mx, --my, --ax, --ay and --tilt.
const useSpotlight = () => {
  useEffect(() => {
    if (typeof window.matchMedia !== "function" || !window.matchMedia("(hover: hover)").matches || prefersReducedMotion()) return undefined;
    let frame = 0;
    let leaning = null;
    const move = (event) => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const panel = event.target.closest?.(".jjx-panel, .jjx-spot, .jjx-tilt");
        if (leaning && leaning !== panel) leaning.style.setProperty("--tilt", "0deg");
        leaning = panel?.classList.contains("jjx-tilt") ? panel : null;
        if (!panel) return;
        const box = panel.getBoundingClientRect();
        panel.style.setProperty("--mx", event.clientX - box.left + "px");
        panel.style.setProperty("--my", event.clientY - box.top + "px");
        if (!leaning) return;
        const across = (event.clientX - box.left) / box.width - 0.5;
        const down = (event.clientY - box.top) / box.height - 0.5;
        panel.style.setProperty("--ax", (-down).toFixed(3));
        panel.style.setProperty("--ay", (across || 0.001).toFixed(3));
        panel.style.setProperty("--tilt", (Math.hypot(across, down) * 12).toFixed(1) + "deg");
      });
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => {
      document.removeEventListener("pointermove", move);
      window.cancelAnimationFrame(frame);
    };
  }, []);
};

// Free closed beta: no payments until REACT_APP_PAYMENTS_ENABLED is "true".
const paymentsPaused = process.env.REACT_APP_PAYMENTS_ENABLED !== "true";

const MainApp = () => {
  const { user } = useAuth();
  const [showAuth, setShowAuth] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [arbitrageToOpen, setArbitrageToOpen] = useState("");
  const [profileSection, setProfileSection] = useState("account");
  const [scrolled, setScrolled] = useState(false);
  const [loopsPaused, setLoopsPaused] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(() => {
    try { return window.localStorage.getItem("jjx-nav-collapsed") === "1"; }
    catch { return false; }
  });
  const [theme, setTheme] = useState(() => {
    try { return window.localStorage.getItem("jjx-theme") || "dark"; }
    catch { return "dark"; }
  });

  useEffect(() => {
    document.documentElement.dataset.jjxTheme = theme;
    try { window.localStorage.setItem("jjx-theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);

  useEffect(() => {
    try { window.localStorage.setItem("jjx-nav-collapsed", navCollapsed ? "1" : "0"); } catch { /* storage may be unavailable */ }
  }, [navCollapsed]);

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

  useScrollReveal(!user);
  useVisibleLoops(!user);
  useSpotlight();

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    if (typeof document.startViewTransition !== "function" || prefersReducedMotion()) { setTheme(next); return; }
    document.startViewTransition(() => {
      flushSync(() => setTheme(next));
      document.documentElement.dataset.jjxTheme = next;
    });
  };
  const openProfile = (section = "account") => {
    setProfileSection(section);
    handleTabChange("profile");
  };

  const openArbitrages = (sessionId = "") => {
    setArbitrageToOpen(sessionId);
    handleTabChange("sessions");
  };

  const openAuth = (mode) => setShowAuth(mode);
  const closeAuth = () => setShowAuth(null);

  if (!user) {
    return (
      <div className={"jjx-landing" + (loopsPaused ? " is-still" : "")}>
        <div className="landing-sky" data-loop aria-hidden="true"><i /><i /><GoldWave paused={loopsPaused} theme={theme} /></div>
        <header className={`landing-header ${scrolled ? "is-scrolled" : ""}`}>
          <div className="landing-header-inner">
            <BrandLockup />
            <nav className="landing-header-links" aria-label="Secciones">
              <a href="#funciones">Funciones</a>
              <a href="#seguridad">Seguridad</a>
              <a href="#precios">Precios</a>
            </nav>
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
              <span className="landing-pill landing-enter" style={{ "--d": 0 }}>
                <LiveDot />
                {paymentsPaused ? "Beta gratuita · Plazas limitadas" : "Binance P2P + Bybit P2P · Importación en vivo"}
              </span>
              <h1 id="landing-title" className="landing-enter" style={{ "--d": 1 }}>
                <Words>Binance + Bybit.</Words>
                <span className="landing-gold">Todo tu P2P, bajo control.</span>
              </h1>
              <p className="landing-lead landing-enter" style={{ "--d": 2 }}>
                Conecta Binance P2P y Bybit P2P con APIs de solo lectura. JJXCAPITAL importa automáticamente las órdenes completadas desde el momento de conexión y las organiza junto a tus sesiones de arbitraje.
              </p>

              <div className="landing-hero-actions landing-enter" style={{ "--d": 3 }}>
                <button
                  className="jjx-btn jjx-btn-primary jjx-btn-lg is-glinting"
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

              <ul className="landing-assurances landing-enter" style={{ "--d": 4 }} aria-label="Garantías de la conexión">
                <li><CheckIcon aria-hidden="true" /> APIs de solo lectura</li>
                <li><CheckIcon aria-hidden="true" /> Importación automática</li>
                <li><CheckIcon aria-hidden="true" /> Beneficio por moneda</li>
              </ul>
            </div>

            <figure className="landing-hero-visual" aria-label="Vista ilustrativa del panel de JJXCAPITAL">
              <HeroPreview paused={loopsPaused} />
              <figcaption>
                Ejemplo ilustrativo. No representa datos de una cuenta real.
                <button type="button" className="landing-pause" aria-pressed={loopsPaused} onClick={() => setLoopsPaused(!loopsPaused)}>
                  {loopsPaused ? <ResumeIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
                  {loopsPaused ? "Reanudar animaciones" : "Pausar animaciones"}
                </button>
              </figcaption>
            </figure>
          </section>

          <FeatureTicker />

          <section className="landing-stats" aria-label="JJXCAPITAL en cifras">
            {stats.map((stat, index) => (
              <div key={stat.label} data-reveal style={{ "--d": index }}>
                <stat.icon className="landing-stat-icon" aria-hidden="true" />
                <strong className="jjx-mono"><CountUp value={stat.value} />{stat.suffix}</strong>
                <span>{stat.label}</span>
              </div>
            ))}
          </section>

          <section className="landing-section landing-features" id="funciones" aria-labelledby="landing-features-title">
            <div className="landing-section-head" data-reveal>
              <h2 id="landing-features-title"><Words>Todo lo esencial, en un panel profesional.</Words></h2>
              <p>Herramientas para organizar operaciones manuales y órdenes P2P sincronizadas, revisar resultados y simular escenarios con claridad.</p>
            </div>
            <ul className="landing-feature-grid">
              {features.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <li key={feature.title} className={"landing-feature jjx-spot jjx-tilt" + (feature.wide ? " is-wide" : "")} data-reveal style={{ "--d": index % 3 }}>
                    <FeatureVisual name={feature.visual} />
                    <h3><span className="jjx-tile"><Icon aria-hidden="true" /></span>{feature.title}</h3>
                    <p>{feature.description}</p>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="landing-section landing-split landing-band" id="seguridad" aria-labelledby="landing-exchanges-title">
            <div className="landing-section-copy" data-reveal>
              <h2 id="landing-exchanges-title"><Words>Tus exchanges, en automático.</Words>{" "}<span className="landing-accent"><Words from={4}>Tus fondos, fuera de alcance.</Words></span></h2>
              <p>
                Conecta Binance y/o Bybit mediante APIs limitadas a consulta. JJXCAPITAL comprueba las órdenes P2P completadas y las incorpora a tu historial desde el momento en que conectas cada API.
              </p>
              <ul className="landing-checklist">
                <li><CheckIcon aria-hidden="true" /><span>Importación automática de nuevas órdenes P2P completadas de Binance y Bybit.</span></li>
                <li><CheckIcon aria-hidden="true" /><span>Permisos de solo lectura: la API no puede crear órdenes, realizar pagos ni liberar activos.</span></li>
                <li><CheckIcon aria-hidden="true" /><span>Las operaciones quedan organizadas en tu historial y pueden vincularse a sesiones compatibles.</span></li>
              </ul>
              <button className="jjx-btn jjx-btn-primary" type="button" onClick={() => openAuth("register")}>
                Crear cuenta y conectar <ArrowRightIcon aria-hidden="true" />
              </button>
            </div>

            <div className="landing-card landing-permission-card jjx-spot jjx-tilt" data-reveal style={{ "--d": 1 }}>
              <div className="landing-card-head">
                <span className="jjx-tile"><ShieldCheckIcon aria-hidden="true" /></span>
                <span className="jjx-mono">Integraciones Binance + Bybit P2P</span>
              </div>
              <ShieldVisual />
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
                  {permissions.map(([label, allowed], index) => (
                    <tr key={label} style={{ "--i": index }} className={allowed ? "is-allowed" : "is-denied"}>
                      <th scope="row">{label}</th>
                      {["Binance", "Bybit"].map((exchange) => (
                        <td key={exchange}>
                          <span className="landing-permission-mark">
                            {allowed
                              ? <CheckIcon aria-label="Permitido" />
                              : <XMarkIcon aria-label="No permitido" />}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="landing-card-foot"><LockClosedIcon aria-hidden="true" /> La importación comienza al conectar cada API en tu perfil.</p>
            </div>
          </section>

          <section className="landing-section landing-split landing-split-reverse landing-glow" aria-labelledby="landing-currencies-title">
            <div className="landing-card landing-profit-card jjx-spot jjx-tilt" data-loop data-reveal aria-label="Ejemplo ilustrativo de beneficio por moneda">
              <Coin3D symbol="€" className="split-coin is-top" />
              <Coin3D symbol="$" className="split-coin is-bottom" />
              <div className="landing-card-head">
                <span className="jjx-tile"><ChartBarSquareIcon aria-hidden="true" /></span>
                <span className="jjx-mono">Beneficio realizado por moneda</span>
              </div>
              <ul>
                {sampleProfit.map(([currency, amount, tone], index) => (
                  <li key={currency} style={{ "--i": index }}>
                    <div className="landing-profit-row">
                      <span className="jjx-currency" data-currency={currency}>{currency}</span>
                      <strong className={"jjx-mono jjx-" + tone}>{amount} {currency}</strong>
                    </div>
                    <Spark currency={currency} loss={tone === "loss"} />
                  </li>
                ))}
              </ul>
              <p className="landing-card-note">Ejemplo ilustrativo · cada divisa por separado</p>
            </div>
            <div className="landing-section-copy" data-reveal style={{ "--d": 1 }}>
              <h2 id="landing-currencies-title"><Words>USD, USDT y EUR</Words>{" "}<span className="landing-accent"><Words from={4}>no se mezclan</Words></span>{" "}<Words from={7}>como si fueran la misma moneda.</Words></h2>
              <p>
                El beneficio realizado se calcula por moneda con el método FIFO. Cada importe conserva su divisa, para que sepas cuánto ganas de verdad en cada una.
              </p>
              <dl className="landing-principles">
                <div><dt><CoinsIcon aria-hidden="true" />Claridad financiera</dt><dd>Cada resultado en su propia unidad de cuenta, fiat o cripto.</dd></div>
                <div><dt><CalculatorIcon aria-hidden="true" />Decisiones informadas</dt><dd>Simula resultados y revisa las comisiones antes de sacar conclusiones.</dd></div>
                <div><dt><DocumentArrowDownIcon aria-hidden="true" />Control de tus datos</dt><dd>Consulta tus registros y exporta el historial cuando lo necesites.</dd></div>
              </dl>
            </div>
          </section>

          <section className="landing-section landing-steps landing-band" aria-labelledby="landing-steps-title">
            <div className="landing-section-head" data-reveal>
              <h2 id="landing-steps-title"><Words>En marcha en tres pasos.</Words></h2>
            </div>
            <ol className="landing-step-list" data-reveal>
              {steps.map(([Icon, title, description], index) => (
                <li key={title} className="jjx-spot" style={{ "--i": index }}>
                  <StepVisual index={index} />
                  <h3><span className="jjx-tile"><Icon aria-hidden="true" /></span>{index + 1}. {title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="landing-section landing-pricing" id="precios" aria-labelledby="landing-pricing-title">
            <div className="landing-section-head" data-reveal>
              <h2 id="landing-pricing-title"><Words>Empieza gratis. Amplía cuando lo necesites.</Words></h2>
            </div>
            <div className="landing-plan-grid">
              <article className="landing-plan jjx-spot jjx-tilt" data-reveal>
                <h3>Gratuito</h3>
                <p className="landing-plan-price"><strong className="jjx-mono">0 €</strong><span>/ siempre</span></p>
                <p className="landing-plan-copy">Para registrar, revisar y organizar tus operaciones.</p>
                <ul>
                  <li><CheckIcon aria-hidden="true" /> Hasta 300 órdenes</li>
                  <li><CheckIcon aria-hidden="true" /> Hasta 150 arbitrajes</li>
                  <li><CheckIcon aria-hidden="true" /> Hasta 50 exportaciones</li>
                </ul>
                <button className="jjx-btn jjx-btn-secondary jjx-btn-block" type="button" onClick={() => openAuth("register")}>Empezar gratis</button>
              </article>
              <article className="landing-plan is-pro jjx-tilt" data-loop data-reveal style={{ "--d": 1 }}>
                <span className="landing-plan-badge">{paymentsPaused ? "Tras la beta" : "Pro"}</span>
                <h3><CrownIcon aria-hidden="true" /> JJXCAPITAL Pro</h3>
                <p className="landing-plan-price"><strong className="jjx-mono">15 USDT</strong><span>/ 30 días</span></p>
                <p className="landing-plan-copy">{paymentsPaused
                  ? "Llegará al terminar la beta gratuita. Durante la beta no se cobra nada."
                  : "Sin límites de uso. Pago en USDT (BEP20) desde tu exchange."}</p>
                <ul>
                  <li><CheckIcon aria-hidden="true" /> Órdenes y arbitrajes ilimitados</li>
                  <li><CheckIcon aria-hidden="true" /> Registros y exportaciones ilimitadas</li>
                  <li><CheckIcon aria-hidden="true" /> Acceso durante 30 días desde la confirmación</li>
                </ul>
                <button className="jjx-btn jjx-btn-primary jjx-btn-block" type="button" onClick={() => openAuth("register")}>Crear cuenta <ArrowRightIcon aria-hidden="true" /></button>
              </article>
            </div>
          </section>

          <section className="landing-cta" aria-labelledby="landing-cta-title" data-loop data-reveal>
            <Candles />
            <Coin3D symbol="₮" className="cta-coin is-left" />
            <Coin3D symbol="€" className="cta-coin is-right" />
            <span className="landing-cta-mark" aria-hidden="true"><BrandMark /></span>
            <h2 id="landing-cta-title"><Words>Todo empieza con un buen registro.</Words></h2>
            <p>Crea tu cuenta y organiza tus operaciones desde un espacio de trabajo claro y profesional.</p>
            <div className="landing-cta-actions">
              <button className="jjx-btn jjx-btn-primary jjx-btn-lg" type="button" onClick={() => openAuth("register")}>
                Crear cuenta gratis <ArrowRightIcon aria-hidden="true" />
              </button>
              <button className="jjx-btn jjx-btn-secondary jjx-btn-lg" type="button" onClick={() => openAuth("login")}>
                Iniciar sesión
              </button>
            </div>
            <p className="landing-cta-note">Las conexiones de Binance y Bybit solo consultan historial; nunca ejecutan órdenes ni retiran fondos.</p>
          </section>
        </main>

        <footer className="landing-footer">
          <div className="landing-footer-inner">
            <BrandLockup footer />
            <p>Herramienta de organización y simulación financiera. No constituye asesoramiento de inversión.</p>
            <nav className="landing-footer-links" aria-label="Información legal">
              <a href={`${process.env.PUBLIC_URL}/privacidad.html`}>Privacidad</a>
              <a href={`${process.env.PUBLIC_URL}/terminos.html`}>Términos</a>
              <a href="mailto:soportejjxcapital@gmail.com">Contactar con soporte</a>
            </nav>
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
    <div className={"app-shell" + (navCollapsed ? " is-nav-collapsed" : "")}>
      <div className="app-backdrop" aria-hidden="true" />
      <NavigationBar
        activeTab={activeTab}
        onTabChange={(tab) => tab === "profile" ? openProfile() : tab === "sessions" ? openArbitrages() : handleTabChange(tab)}
        theme={theme}
        onToggleTheme={toggleTheme}
        collapsed={navCollapsed}
        onToggleCollapsed={() => setNavCollapsed((current) => !current)}
      />
      <main className="app-content">
        <EmailVerificationNotice />
        <SectionErrorBoundary key={activeTab} onReturn={() => handleTabChange("dashboard")}>
          <div className="app-view">
            {activeTab === "dashboard" && (
              <Dashboard
                theme={theme}
                onToggleTheme={toggleTheme}
                onOpenProfile={openProfile}
                onOpenOperations={() => handleTabChange("operations")}
                onOpenHistory={() => handleTabChange("history")}
                onOpenArbitrages={openArbitrages}
              />
            )}
            {activeTab === "simulator" && <UnifiedSimulator />}
            {activeTab === "sessions" && <ArbitrageSessions initialSelectedId={arbitrageToOpen} onOpenOperations={(sessionId) => {
              setSelectedSessionId(sessionId);
              handleTabChange("operations");
            }} />}
            {activeTab === "operations" && <Operations initialSessionId={selectedSessionId} onOpenArbitrages={() => openArbitrages()} />}
            {activeTab === "history" && <History />}
            {activeTab === "profile" && <Profile initialSection={profileSection} />}
          </div>
        </SectionErrorBoundary>
      </main>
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
