import React, { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import { CoinPair, ExchangeName, LiveDot } from "./ui/marks";
import { BoltIcon, ArrowDownTrayIcon, PlusIcon, CheckCircleIcon, PlayIcon, TrashIcon, DocumentPlusIcon, PencilSquareIcon } from "./ui/icons";
import { TabIndicator } from "./ui/motion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { calculateArbitrageSessionResult, calculateDashboardMetrics, calculateDashboardSummaryMetrics, getAccountingCryptoAmount, getOperationDate } from "../utils/financialCalculations";
import { buildProfessionalExcelXml, downloadExcelXml } from "../utils/spreadsheet";
import { formatCurrencyAmount } from "../utils/numberFormatting";
import { loadBybitPreviewOperations } from "../utils/bybitP2POperations";

const FIAT_CURRENCIES = ["EUR", "USD", "VES", "COP", "ARS", "MXN", "BRL", "PEN", "CLP", "GBP"];
const CRYPTO_CURRENCIES = ["USDT", "USDC", "BTC", "ETH", "BNB", "DAI"];
const ARBITRAGE_TYPES = ["Comercio P2P", "P2P entre plataformas"];
const money = (value, currency) => formatCurrencyAmount(value, currency) + " " + currency;
const formatDate = (value) => {
  const date = getOperationDate(value);
  return date ? date.toLocaleString("es-ES") : "Fecha no disponible";
};

const preciseRate = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 8 });
const MOVES_STEP = 15;
const toneOf = (value) => (value > 0 ? "text-gain" : value < 0 ? "text-loss" : "");
const percent = (value) => value.toFixed(2).replace(".", ",") + " %";
const plural = (count, one, many) => count + " " + (count === 1 ? one : many);

export default function ArbitrageSessions({ onOpenOperations, initialSelectedId = "" }) {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [operations, setOperations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState(initialSelectedId);
  const [moves, setMoves] = useState("all");
  const [visibleMoves, setVisibleMoves] = useState(MOVES_STEP);
  const [showCapitalEditor, setShowCapitalEditor] = useState(false);
  const [capitalDraft, setCapitalDraft] = useState("");
  const [draft, setDraft] = useState({ name: "", strategy: "Comercio P2P", initialCapitalType: "fiat", fiat: "EUR", crypto: "USDT", initialCapital: "" });

  const loadData = async () => {
    if (!user?.uid) {
      setSessions([]);
      setOperations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadFailed(false);
    setError("");
    try {
      const [sessionSnapshot, operationSnapshot] = await Promise.all([
        getDocs(collection(db, "users", user.uid, "sessions")),
        getDocs(collection(db, "users", user.uid, "operations")),
      ]);
      const records = sessionSnapshot.docs.map(item => ({ id: item.id, ...item.data() }));
      records.sort((a, b) => (getOperationDate(b.createdAt)?.getTime() || 0) - (getOperationDate(a.createdAt)?.getTime() || 0));
      const savedOperations = operationSnapshot.docs.map(item => ({ id: item.id, ...item.data() }));
      savedOperations.push(...await loadBybitPreviewOperations(user));
      savedOperations.sort((a, b) => (getOperationDate(b.timestamp)?.getTime() || 0) - (getOperationDate(a.timestamp)?.getTime() || 0));
      setSessions(records);
      setOperations(savedOperations);
      setSelected(current => records.some(item => item.id === current) ? current : (records.find(item => item.status === "active")?.id || records[0]?.id || ""));
    } catch (loadError) {
      setLoadFailed(true);
      console.error("Error loading arbitrages:", loadError);
      setError(loadError?.code === "permission-denied"
        ? "Firebase ha rechazado el acceso. Hay que desplegar las reglas de Firestore actualizadas para sesiones y operaciones."
        : "No se pudieron cargar tus arbitrajes y movimientos. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [user?.uid]);

  const activeSessions = sessions.filter(item => item.status === "active");
  const duplicateActiveSession = activeSessions.find(item =>
    String(item.fiat || "").trim().toUpperCase() === String(draft.fiat || "").trim().toUpperCase() &&
    String(item.crypto || "").trim().toUpperCase() === String(draft.crypto || "").trim().toUpperCase()
  );
  const openExistingSession = () => {
    if (!duplicateActiveSession) return;
    setSelected(duplicateActiveSession.id);
    setShowCreate(false);
  };
  const openSession = (id) => {
    setSelected(id);
    setShowCapitalEditor(false);
    setCapitalDraft("");
    setMoves("all");
    setVisibleMoves(MOVES_STEP);
  };
  const resultById = useMemo(
    () => Object.fromEntries(sessions.map(item => [item.id, calculateArbitrageSessionResult(item, operations)])),
    [sessions, operations]
  );
  const selectedSession = sessions.find(item => item.id === selected);
  const sessionOperations = useMemo(
    () => selectedSession ? operations.filter(item => item.sessionId === selectedSession.id) : [],
    [operations, selectedSession]
  );
  const stats = useMemo(() => {
    if (!selectedSession) return { profit: 0, profitCrypto: 0, buyFiat: 0, sellFiat: 0, buyCrypto: 0, sellCrypto: 0, fiatBalance: 0, cryptoBalance: 0, percentage: 0, baseCurrency: "EUR", count: 0 };
    const accountingOperations = sessionOperations.filter(item =>
      (!selectedSession.crypto || String(item.crypto || "").toUpperCase() === String(selectedSession.crypto).toUpperCase()) &&
      (!selectedSession.fiat || String(item.fiat || "").toUpperCase() === String(selectedSession.fiat).toUpperCase())
    );
    const calculations = calculateDashboardMetrics(accountingOperations);
    const sessionResult = calculateArbitrageSessionResult(selectedSession, accountingOperations);
    const add = (type, field) => accountingOperations
      .filter(item => item.operation_type === type)
      .reduce((total, item) => {
        const value = Number(item[field]);
        return total + (Number.isFinite(value) ? value : 0);
      }, 0);
    const initialCapital = Number(selectedSession.initialCapital) || 0;
    const startsWithCrypto = sessionResult.isCryptoBase;
    const profitCrypto = accountingOperations
      .filter(item => item.operation_type === "Venta")
      .reduce((total, item) => {
        const realized = calculations.realizedProfitByOperation?.[item.id];
        const rate = Number(item.exchange_rate);
        return realized && Number.isFinite(rate) && rate > 0
          ? total + realized.profit / rate
          : total;
      }, 0);
    const netCryptoChange = accountingOperations.reduce((total, item) => {
      const quantity = getAccountingCryptoAmount(item);
      if (!Number.isFinite(quantity)) return total;
      if (item.operation_type === "Compra") return total + quantity;
      if (item.operation_type === "Venta") return total - quantity;
      return total;
    }, 0);
    return {
      profit: sessionResult.profit,
      profitCrypto: startsWithCrypto ? sessionResult.profit : profitCrypto,
      buyFiat: add("Compra", "fiat_amount"),
      sellFiat: add("Venta", "fiat_amount"),
      buyCrypto: add("Compra", "crypto_amount"),
      sellCrypto: add("Venta", "crypto_amount"),
      fiatBalance: (startsWithCrypto ? 0 : initialCapital) + add("Venta", "fiat_amount") - add("Compra", "fiat_amount"),
      cryptoBalance: (startsWithCrypto ? initialCapital : 0) + netCryptoChange,
      percentage: sessionResult.roi,
      baseCurrency: sessionResult.baseCurrency,
      count: sessionOperations.length,
    };
  }, [selectedSession, sessionOperations]);

  const createSession = async (event) => {
    event.preventDefault();
    if (!user?.uid) return;
    if (!["fiat", "crypto"].includes(draft.initialCapitalType) || !FIAT_CURRENCIES.includes(draft.fiat) || !CRYPTO_CURRENCIES.includes(draft.crypto)) {
      setError("Selecciona el tipo de inicio, una divisa fiat y una criptomoneda válidas.");
      return;
    }
    if (draft.initialCapital.trim() !== "" &&
        (!Number.isFinite(Number(draft.initialCapital)) || Number(draft.initialCapital) <= 0)) {
      setError("El capital inicial debe ser un importe mayor que cero. Si aún no lo sabes, deja el campo vacío.");
      return;
    }
    const name = draft.name.trim() || (draft.fiat + " / " + draft.crypto + " · " + new Date().toLocaleDateString("es-ES"));
    setSaving(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/sessions/create", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          strategy: draft.strategy,
          fiat: draft.fiat,
          crypto: draft.crypto,
          initialCapitalType: draft.initialCapitalType,
          initialCapital: draft.initialCapital.trim() === "" ? null : Number(draft.initialCapital),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.session?.id) {
        throw new Error(payload.error || "No se pudo crear el arbitraje.");
      }
      const created = payload.session;
      setDraft({ name: "", strategy: "Comercio P2P", initialCapitalType: "fiat", fiat: "EUR", crypto: "USDT", initialCapital: "" });
      setShowCreate(false);
      setSelected(created.id);
      await loadData();
      setSelected(created.id);
    } catch (saveError) {
      console.error("Error creating arbitrage:", saveError);
      setError(saveError?.message || "No se pudo crear el arbitraje. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const saveSessionCapital = async (event) => {
    event.preventDefault();
    if (!selectedSession || !user?.uid) return;
    const amount = Number(capitalDraft);
    if (capitalDraft.trim() === "" || !Number.isFinite(amount) || amount <= 0) {
      setError("Introduce un capital inicial válido mayor que cero.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/sessions/capital", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: selectedSession.id, initialCapital: amount }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "No se pudo guardar el capital inicial.");
      setShowCapitalEditor(false);
      setCapitalDraft("");
      await loadData();
      setSelected(selectedSession.id);
    } catch (capitalError) {
      console.error("Error saving session capital:", capitalError);
      setError(capitalError?.message || "No se pudo guardar el capital inicial.");
    } finally {
      setSaving(false);
    }
  };

  const setSessionStatus = async (status) => {
    if (!selectedSession || !user?.uid) return;
    setSaving(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/sessions/status", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: selectedSession.id, status }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "No se pudo actualizar el estado del arbitraje.");
      await loadData();
      setSelected(selectedSession.id);
    } catch (statusError) {
      console.error("Error updating arbitrage status:", statusError);
      setError(statusError?.message || "No se pudo actualizar el estado del arbitraje.");
    } finally {
      setSaving(false);
    }
  };

  const removeSession = async () => {
    if (!selectedSession || !user?.uid) return;
    const linkedOperations = operations.filter(item => item.sessionId === selectedSession.id);
    if (linkedOperations.length) {
      setError("Este arbitraje ya tiene operaciones. Ciérralo para conservar su historial; no se puede eliminar mientras tenga movimientos.");
      return;
    }
    if (!window.confirm("¿Eliminar este arbitraje vacío? Esta acción no se puede deshacer.")) return;
    setSaving(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/sessions/delete", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: selectedSession.id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "No se pudo eliminar el arbitraje.");
      setSelected("");
      await loadData();
    } catch (deleteError) {
      console.error("Error deleting arbitrage:", deleteError);
      setError(deleteError?.message || "No se pudo eliminar el arbitraje.");
    } finally {
      setSaving(false);
    }
  };

  const exportSession = async () => {
    if (!selectedSession || !user?.getIdToken || saving) return;
    setSaving(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/usage/record-export", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ source: "arbitrage_session" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "No se puede exportar con el plan actual.");

      const fiatCurrency = selectedSession.fiat || "EUR";
      const cryptoCurrency = selectedSession.crypto || "USDT";
      const isCryptoStart = selectedSession.initialCapitalType === "crypto";
      const initialCapital = Number(selectedSession.initialCapital);
      const hasInitialCapital = Number.isFinite(initialCapital) && initialCapital > 0;
      const capitalCurrency = selectedSession.initialCapitalCurrency || (isCryptoStart ? cryptoCurrency : fiatCurrency);
      const baseCurrency = stats.baseCurrency || capitalCurrency || fiatCurrency;
      const roiLabel = Number.isFinite(stats.percentage) ? stats.percentage.toFixed(2) + "%" : "Pendiente";
      const profitLabel = "Beneficio / pérdida en moneda base";
      const fiatBalanceLabel = hasInitialCapital ? "Saldo fiat estimado" : "Flujo neto fiat";
      const cryptoBalanceLabel = isCryptoStart && hasInitialCapital ? "Cripto neta" : "Variación neta cripto";

      const summaryHeaders = ["Indicador", "Valor", "Moneda", "Detalle"];
      const summaryRows = [
        ["Arbitraje", selectedSession.name || "", "", ""],
        ["Estado", selectedSession.status === "active" ? "En curso" : "Terminado", "", ""],
        ["Tipo de arbitraje", selectedSession.strategy || "Comercio P2P", "", ""],
        ["Par de monedas", fiatCurrency + " / " + cryptoCurrency, "", ""],
        ["Inicio por", isCryptoStart ? "Criptomoneda" : "Fiat", "", ""],
        ["Capital inicial", hasInitialCapital ? initialCapital : "No registrado", hasInitialCapital ? capitalCurrency : "", ""],
        [profitLabel, stats.profit, baseCurrency, isCryptoStart ? "FIFO · recompras emparejadas" : "FIFO · ventas emparejadas"],
        ["Beneficio equivalente en cripto", stats.profitCrypto, cryptoCurrency, "Equivalencia estimada"],
        [fiatBalanceLabel, stats.fiatBalance, fiatCurrency, "Flujo calculado con los movimientos registrados"],
        [cryptoBalanceLabel, stats.cryptoBalance, cryptoCurrency, "No representa el saldo real del exchange"],
        ["ROI sobre capital inicial", Number.isFinite(stats.percentage) ? stats.percentage : "Pendiente", Number.isFinite(stats.percentage) ? "%" : "", hasInitialCapital ? "Calculado sobre el capital inicial registrado" : "Registra el capital inicial para calcular el ROI"],
        ["Movimientos", stats.count, "", ""],
        ["Compras", buyOperations.length, "", "Total fiat: " + money(stats.buyFiat, fiatCurrency) + " · Total cripto: " + money(stats.buyCrypto, cryptoCurrency)],
        ["Ventas", sellOperations.length, "", "Total fiat: " + money(stats.sellFiat, fiatCurrency) + " · Total cripto: " + money(stats.sellCrypto, cryptoCurrency)],
      ];

      const accountingOperations = sessionOperations.filter(item =>
        (!selectedSession.crypto || String(item.crypto || "").toUpperCase() === String(selectedSession.crypto).toUpperCase()) &&
        (!selectedSession.fiat || String(item.fiat || "").toUpperCase() === String(selectedSession.fiat).toUpperCase())
      );
      const fifoMetrics = calculateDashboardSummaryMetrics(accountingOperations, [selectedSession]);
      const closingType = isCryptoStart ? "Compra" : "Venta";
      const sortedOperations = [...accountingOperations].sort((a, b) => {
        const dateA = getOperationDate(a.timestamp)?.getTime() ?? Number.POSITIVE_INFINITY;
        const dateB = getOperationDate(b.timestamp)?.getTime() ?? Number.POSITIVE_INFINITY;
        return dateA - dateB;
      });
      const operationHeaders = [
        "Movimiento", "Plataforma", "Cantidad cripto", "Activo cripto", "Precio de cambio",
        "Moneda fiat", "Importe fiat", "Comisión", "Moneda de comisión", "Cantidad emparejada",
        "Ingreso emparejado", "Coste emparejado", "Beneficio realizado", "Moneda de beneficio",
        "Cobertura FIFO", "Fecha y hora"
      ];
      const operationRows = sortedOperations.map(item => {
        const realization = item.operation_type === closingType ? fifoMetrics.realizedProfitByOperation?.[item.id] : null;
        const knownProfit = realization && realization.matchedQuantity > 0;
        const costCoverage = item.operation_type !== closingType
          ? (isCryptoStart ? "No aplica (venta)" : "No aplica (compra)")
          : !realization
            ? "No calculable"
            : realization.fullyMatched
              ? "Completo"
              : knownProfit
                ? "Parcial"
                : "Sin coste conocido";
        return [
          item.operation_type || "",
          item.exchange || "",
          item.crypto_amount ?? "",
          item.crypto || cryptoCurrency,
          item.exchange_rate ?? "",
          item.fiat || fiatCurrency,
          item.fiat_amount ?? "",
          item.fee ?? "",
          item.fee_currency || (item.operation_type === "Venta" ? item.fiat : item.crypto) || "",
          knownProfit ? realization.matchedQuantity : "",
          knownProfit ? realization.matchedProceeds : "",
          knownProfit ? realization.matchedCost : "",
          knownProfit ? realization.profit : "",
          knownProfit ? realization.currency : "",
          costCoverage,
          getOperationDate(item.timestamp) || "",
        ];
      });

      const generatedAt = new Date().toLocaleString("es-ES");
      const excelXml = buildProfessionalExcelXml({
        headers: summaryHeaders,
        rows: summaryRows,
        title: "JJXCAPITAL · RESUMEN DE ARBITRAJE",
        subtitle: (selectedSession.name || "Arbitraje") + " · " + fiatCurrency + " / " + cryptoCurrency + " · Exportado el " + generatedAt,
        summary: [
          { label: "CAPITAL INICIAL", value: hasInitialCapital ? money(initialCapital, capitalCurrency) : "No registrado" },
          { label: "BENEFICIO / PÉRDIDA", value: money(stats.profit, baseCurrency) },
          { label: "ROI", value: roiLabel },
          { label: "MOVIMIENTOS", value: stats.count },
        ],
        note: "El resumen refleja únicamente los movimientos registrados en este arbitraje. Los saldos son estimaciones del registro y no representan el saldo real del exchange.",
        sheetName: "Resumen",
        numericColumns: [1],
        additionalSheets: [{
          name: "Movimientos y FIFO",
          title: "JJXCAPITAL · Movimientos del arbitraje",
          subtitle: "Detalle cronológico de compras y ventas · " + operationRows.length + " registros",
          note: (isCryptoStart
            ? "El beneficio se calcula al recomprar: la cantidad emparejada es el fiat gastado, y el coste, la cripto que vendiste para obtenerlo (FIFO)."
            : "El beneficio realizado y el coste emparejado se calculan con FIFO usando las compras registradas en esta sesión.") + " Las operaciones sin coste conocido se identifican expresamente.",
          headers: operationHeaders,
          rows: operationRows,
          numericColumns: [2, 4, 6, 7, 9, 10, 11, 12],
          dateColumns: [15],
          typeColumn: 0,
          coverageColumn: 14,
        }],
      });
      downloadExcelXml("JJXCAPITAL-arbitraje-" + (selectedSession.name || "sesion").replace(/[^a-z0-9_-]/gi, "-") + ".xls", excelXml);
    } catch (exportError) {
      setError(exportError?.message || "No se pudo exportar el arbitraje.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="jjx-screen"><div className="mx-auto max-w-6xl space-y-5">
        <header className="jjx-page-head"><h1><BoltIcon aria-hidden="true" />Mis arbitrajes</h1></header>
        <p className="sr-only" role="status">Cargando tus arbitrajes y operaciones…</p>
        <div className="arbitrage-layout" aria-hidden="true">
          <div className="jjx-panel history-loading">{[0, 1, 2].map((row) => <div key={row} className="jjx-skeleton" />)}</div>
          <div className="jjx-panel history-loading">{[0, 1, 2, 3, 4].map((row) => <div key={row} className="jjx-skeleton" />)}</div>
        </div>
      </div></div>
    );
  }

  const buyOperations = sessionOperations.filter(item => item.operation_type === "Compra");
  const sellOperations = sessionOperations.filter(item => item.operation_type === "Venta");

  const moveTabs = [["all", "Todos", sessionOperations], ["buy", "Compras", buyOperations], ["sell", "Ventas", sellOperations]];
  const shownMoves = moveTabs.find(([id]) => id === moves)[2];
  const pair = (item) => (item.fiat || "EUR") + " / " + (item.crypto || "USDT");
  const isActive = selectedSession?.status === "active";
  const startsWithCrypto = selectedSession?.initialCapitalType === "crypto";
  const hasCapital = Number(selectedSession?.initialCapital) > 0;
  const capitalCurrency = selectedSession?.initialCapitalCurrency || (startsWithCrypto ? selectedSession?.crypto : selectedSession?.fiat) || "EUR";

  return (
    <div className="jjx-screen"><div className="mx-auto max-w-6xl space-y-5">
      <header className="jjx-page-head">
          <div>
            <h1><BoltIcon aria-hidden="true" />Mis arbitrajes</h1>
            <p>Cada par de monedas, con sus propias compras, ventas y resultado.</p>
          </div>
          <button type="button" onClick={() => { setError(""); setShowCreate(true); }} disabled={loadFailed} className={selectedSession ? "jjx-button-secondary" : "jjx-button-primary"}><PlusIcon className="h-4 w-4" /> Nuevo arbitraje</button>
      </header>

      {error && !showCreate && <div role="alert" className="jjx-notice jjx-notice-loss">{error}</div>}

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="jjx-edit-dialog sm:max-w-[560px] bg-panel border border-rule text-white">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-white">Nuevo arbitraje</DialogTitle>
            <DialogDescription className="text-gray-400">Elige el par y con qué moneda empiezas. Lo demás es opcional.</DialogDescription>
          </DialogHeader>
          <form onSubmit={createSession} className="arbitrage-create">
            {error && <div role="alert" className="jjx-notice jjx-notice-loss is-wide">{error}</div>}
            <div className="operation-field is-wide">
              <span id="arbitrage-start-label" className="operation-label">Empiezas con</span>
              <div className="operation-side is-neutral" role="group" aria-labelledby="arbitrage-start-label">
                <TabIndicator />
                {[["fiat", "Moneda fiat"], ["crypto", "Criptomoneda"]].map(([type, label]) => (
                  <button key={type} type="button" aria-pressed={draft.initialCapitalType === type} onClick={() => setDraft(v => ({ ...v, initialCapitalType: type, initialCapital: "" }))}>{label}</button>
                ))}
              </div>
              <p className="operation-hint">{draft.initialCapitalType === "crypto" ? "La primera operación será una venta." : "La primera operación será una compra."}</p>
            </div>
            <label className="operation-field"><span className="operation-label">Moneda fiat</span>
              <select value={draft.fiat} onChange={e => setDraft(v => ({ ...v, fiat: e.target.value, initialCapital: "" }))} className="jjx-select">{FIAT_CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}</select>
            </label>
            <label className="operation-field"><span className="operation-label">Criptomoneda</span>
              <select value={draft.crypto} onChange={e => setDraft(v => ({ ...v, crypto: e.target.value, initialCapital: "" }))} className="jjx-select">{CRYPTO_CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}</select>
            </label>
            <label className="operation-field"><span className="operation-label">Tipo de arbitraje</span>
              <select value={draft.strategy} onChange={e => setDraft(v => ({ ...v, strategy: e.target.value }))} className="jjx-select">{ARBITRAGE_TYPES.map(type => <option key={type}>{type}</option>)}</select>
            </label>
            <label className="operation-field"><span className="operation-label">Capital inicial ({draft.initialCapitalType === "crypto" ? draft.crypto : draft.fiat}), opcional</span>
              <input type="number" inputMode="decimal" min="0" step="any" value={draft.initialCapital} onChange={e => setDraft(v => ({ ...v, initialCapital: e.target.value }))} placeholder="Puedes añadirlo después" className="jjx-input" />
            </label>
            <label className="operation-field is-wide"><span className="operation-label">Nombre, opcional</span>
              <input value={draft.name} onChange={e => setDraft(v => ({ ...v, name: e.target.value }))} maxLength={80} placeholder="EUR / USDT · turno de mañana" className="jjx-input" />
            </label>
            {duplicateActiveSession && (
              <div role="alert" className="jjx-notice jjx-notice-caution is-wide">
                <p>Ya tienes un arbitraje en curso con {draft.fiat} / {draft.crypto}: {duplicateActiveSession.name}. Termínalo antes de crear otro con el mismo par. <button type="button" onClick={openExistingSession} className="font-semibold underline underline-offset-2">Abrir el existente</button></p>
              </div>
            )}
            <div className="arbitrage-create-actions is-wide">
              <button type="button" onClick={() => setShowCreate(false)} className="jjx-button-secondary">Cancelar</button>
              <button disabled={saving || Boolean(duplicateActiveSession)} type="submit" className="jjx-button-primary">{saving ? "Guardando…" : "Crear arbitraje"}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {!selectedSession && loadFailed ? (
        <button type="button" onClick={loadData} className="jjx-button-secondary">Volver a intentar</button>
      ) : !selectedSession ? (
        <div className="jjx-empty">
          <span className="jjx-tile"><BoltIcon aria-hidden="true" /></span>
          <strong>Crea tu primer arbitraje</strong>
          <p>Por ejemplo, EUR / USDT. Cada arbitraje guarda sus propias compras, ventas y resultado.</p>
          <button type="button" onClick={() => setShowCreate(true)} className="jjx-button-primary mt-2"><PlusIcon className="h-4 w-4" /> Crear arbitraje</button>
        </div>
      ) : (
      <div className="arbitrage-layout">
        {sessions.length > 1 && (
          <select className="jjx-select arbitrage-picker" aria-label="Elegir arbitraje" value={selected} onChange={e => openSession(e.target.value)}>
            {sessions.map(item => <option key={item.id} value={item.id}>{item.name} · {pair(item)}{item.status === "active" ? "" : " · Terminado"}</option>)}
          </select>
        )}
        <nav className="jjx-panel arbitrage-list" aria-label="Tus arbitrajes">
          {[["En curso", activeSessions], ["Terminados", sessions.filter(item => item.status !== "active")]].filter(([, items]) => items.length > 0).map(([title, items]) => (
            <section key={title}>
              <h2>{title} <small>{items.length}</small></h2>
              <ul>
                {items.map(item => (
                  <li key={item.id}>
                    <button type="button" aria-current={selected === item.id ? "true" : undefined} onClick={() => openSession(item.id)}>
                      <CoinPair fiat={item.fiat} crypto={item.crypto} />
                      <strong>{item.name}</strong>
                      <span>{pair(item)}</span>
                      <b className={toneOf(resultById[item.id].profit)}>{money(resultById[item.id].profit, resultById[item.id].baseCurrency)}</b>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <div className="arbitrage-detail">
          <section className="jjx-panel arbitrage-summary" aria-labelledby="arbitrage-title">
            <header>
              <CoinPair fiat={selectedSession.fiat} crypto={selectedSession.crypto} />
              <div>
                <h2 id="arbitrage-title">{selectedSession.name}</h2>
                <p><span className={"jjx-stamp " + (isActive ? "jjx-stamp-gain" : "jjx-stamp-muted")}>{isActive && <LiveDot />}{isActive ? "En curso" : "Terminado"}</span> {pair(selectedSession)} · {selectedSession.strategy || "Comercio P2P"}</p>
              </div>
              <div className="arbitrage-actions">
                {isActive && <button type="button" onClick={() => onOpenOperations?.(selectedSession.id)} className="jjx-button-primary"><DocumentPlusIcon className="h-4 w-4" /> Registrar compra/venta</button>}
                <button type="button" onClick={exportSession} disabled={saving} className="jjx-button-secondary"><ArrowDownTrayIcon className="h-4 w-4" /> Exportar Excel</button>
                {isActive
                  ? <button type="button" disabled={saving} onClick={() => setSessionStatus("closed")} className="jjx-button-secondary"><CheckCircleIcon className="h-4 w-4" /> Terminar</button>
                  : <button type="button" disabled={saving} onClick={() => setSessionStatus("active")} className="jjx-button-secondary"><PlayIcon className="h-4 w-4" /> Reabrir</button>}
                {stats.count === 0 && <button type="button" disabled={saving} onClick={removeSession} aria-label="Eliminar arbitraje vacío" title="Eliminar arbitraje vacío" className="jjx-button-secondary"><TrashIcon className="h-4 w-4" /></button>}
              </div>
            </header>

            <div className="arbitrage-result">
              <div>
                <span>Resultado</span>
                <strong className={toneOf(stats.profit)}>{stats.profit > 0 ? "+" : ""}{money(stats.profit, stats.baseCurrency || capitalCurrency)}</strong>
              </div>
              <div>
                <span>ROI</span>
                <strong className={Number.isFinite(stats.percentage) ? toneOf(stats.percentage) : ""}>{Number.isFinite(stats.percentage) ? percent(stats.percentage) : "—"}</strong>
              </div>
            </div>

            <dl className="arbitrage-stats">
              <div>
                <dt>Capital inicial
                  <button type="button" disabled={saving} aria-expanded={showCapitalEditor} aria-label={hasCapital ? "Editar capital inicial" : "Registrar capital inicial"} title={hasCapital ? "Editar capital inicial" : "Registrar capital inicial"} onClick={() => { setCapitalDraft(hasCapital ? String(selectedSession.initialCapital) : ""); setShowCapitalEditor(value => !value); }}><PencilSquareIcon aria-hidden="true" /></button>
                </dt>
                <dd>{hasCapital ? money(selectedSession.initialCapital, capitalCurrency) : "Sin registrar"}</dd>
              </div>
              <div><dt>{hasCapital ? "Saldo fiat estimado" : "Flujo neto fiat"}</dt><dd className={stats.fiatBalance < 0 ? "text-loss" : ""}>{money(stats.fiatBalance, selectedSession.fiat || "EUR")}</dd></div>
              <div><dt>{hasCapital ? "Cripto neta" : "Variación neta cripto"}</dt><dd>{money(stats.cryptoBalance, selectedSession.crypto || "USDT")}</dd></div>
              <div><dt>Equivalente en cripto</dt><dd>{money(stats.profitCrypto, selectedSession.crypto || "USDT")}</dd></div>
              <div><dt>Total comprado</dt><dd>{money(stats.buyFiat, selectedSession.fiat || "EUR")}</dd></div>
              <div><dt>Total vendido</dt><dd>{money(stats.sellFiat, selectedSession.fiat || "EUR")}</dd></div>
            </dl>

            {showCapitalEditor && (
              <form onSubmit={saveSessionCapital} className="arbitrage-capital">
                <label className="operation-field"><span className="operation-label">Capital inicial ({startsWithCrypto ? selectedSession.crypto : selectedSession.fiat})</span>
                  <input type="number" inputMode="decimal" min="0" step="any" value={capitalDraft} onChange={e => setCapitalDraft(e.target.value)} placeholder="Importe inicial" className="jjx-input" />
                </label>
                <button type="submit" disabled={saving} className="jjx-button-primary">{saving ? "Guardando…" : "Guardar capital"}</button>
                <button type="button" disabled={saving} onClick={() => setShowCapitalEditor(false)} className="jjx-button-secondary">Cancelar</button>
                <p className="operation-hint">Sirve de referencia para los saldos y el ROI. Puedes corregirlo después.</p>
              </form>
            )}
          </section>

          <section className="jjx-panel arbitrage-moves" aria-labelledby="arbitrage-moves-title">
            <header>
              <h2 id="arbitrage-moves-title">Movimientos</h2>
              <div className="jjx-tabs" role="group" aria-label="Tipo de movimiento">
                <TabIndicator />
                {moveTabs.map(([id, label, items]) => (
                  <button key={id} type="button" aria-pressed={moves === id} onClick={() => { setMoves(id); setVisibleMoves(MOVES_STEP); }}>{label} <small>{items.length}</small></button>
                ))}
              </div>
            </header>
            {shownMoves.length === 0 ? (
              <p className="arbitrage-moves-empty">{moves === "all" ? "Todavía no hay movimientos en este arbitraje." : moves === "buy" ? "Todavía no hay compras en este arbitraje." : "Todavía no hay ventas en este arbitraje."}</p>
            ) : (
              <table className="arbitrage-table">
                <thead><tr><th scope="col">Fecha</th><th scope="col">Tipo</th><th scope="col">Plataforma</th><th scope="col">Cantidad</th><th scope="col">Precio</th><th scope="col">Importe</th></tr></thead>
                <tbody>
                  {shownMoves.slice(0, visibleMoves).map(item => (
                    <tr key={item.id}>
                      <td className="is-date">{formatDate(item.timestamp)}</td>
                      <td className="is-kind"><span className={"history-kind" + (item.operation_type === "Venta" ? " is-sale" : "")}>{item.operation_type || "—"}</span></td>
                      <td className="is-exchange"><ExchangeName name={item.exchange} /></td>
                      <td className="is-qty">{money(item.crypto_amount, item.crypto || selectedSession.crypto)}</td>
                      <td className="is-rate">{item.exchange_rate ? preciseRate.format(item.exchange_rate) : "—"}</td>
                      <td className="is-fiat">{money(item.fiat_amount, item.fiat || selectedSession.fiat)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {shownMoves.length > visibleMoves && (
              <button type="button" className="arbitrage-more" onClick={() => setVisibleMoves(count => count + MOVES_STEP)}>Ver {Math.min(MOVES_STEP, shownMoves.length - visibleMoves)} más de {shownMoves.length}</button>
            )}
          </section>
          <details className="jjx-more px-1"><summary>Cómo se calculan estas cifras</summary><p>{plural(stats.count, "movimiento registrado", "movimientos registrados")}. {startsWithCrypto ? "Al empezar con cripto, el resultado es la cripto que ganas o pierdes al recomprar con lo que cobraste (FIFO). Lo vendido y aún sin recomprar no cuenta." : "El resultado solo cuenta ventas cubiertas por compras anteriores de este arbitraje (FIFO)."} Si vendes cripto que ya tenías fuera del registro, su coste no se puede deducir. Los saldos muestran lo anotado, no el saldo real de tu exchange, y el ROI necesita el capital inicial.</p></details>
        </div>
      </div>
      )}
    </div>
    </div>
  );
}
