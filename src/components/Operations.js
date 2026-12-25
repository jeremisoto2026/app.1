import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { saveOperation } from '../services/database';
import { calculateOperationAmounts, calculateArbitrageSessionBalances } from '../utils/financialCalculations';
import { formatCryptoAmount, formatFiatAmount } from '../utils/numberFormatting';
import { parseOperationDate, toLocalInputValue } from '../utils/operationDate';
import { loadBybitPreviewOperations } from '../utils/bybitP2POperations';
import { TabIndicator } from "./ui/motion";
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Alert, AlertDescription } from './ui/alert';
import { DrawnCheck } from './ui/marks';
import { BoltIcon, CoinsIcon, DocumentTextIcon, PlusCircleIcon, TagIcon } from "./ui/icons";

const Operations = ({ initialSessionId = '', onOpenArbitrages }) => {
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    order_id: '',
    exchange: '',
    operation_type: '',
    crypto: '',
    fiat: '',
    crypto_amount: '',
    fiat_amount: '',
    exchange_rate: '',
    fee: '0'
  });
  // Empty means "now"; it only holds a value once the user picks another moment.
  const [operationDate, setOperationDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [sessions, setSessions] = useState([]);
  const [sessionOperations, setSessionOperations] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);
  const [sessionsLoading, setSessionsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadSessions = async () => {
      if (!user?.uid) {
        setSessions([]);
        setSessionOperations([]);
        setSelectedSessionId('');
        setSessionsLoading(false);
        return;
      }
      setSessionsLoading(true);
      try {
        const [snapshot, operationsSnapshot] = await Promise.all([
          getDocs(collection(db, 'users', user.uid, 'sessions')),
          getDocs(collection(db, 'users', user.uid, 'operations')),
        ]);
        const records = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
        const operationRecords = operationsSnapshot.docs.map(item => ({ id: item.id, ...item.data() }));
        operationRecords.push(...await loadBybitPreviewOperations(user));
        const active = records.filter(item => item.status === 'active');
        if (!cancelled) {
          setSessions(records);
          setSessionOperations(operationRecords);
          const next = active.find(item => item.id === initialSessionId) || active[0];
          setSelectedSessionId(next?.id || '');
        }
      } catch (loadError) {
        console.error('Error al cargar los arbitrajes para Operaciones:', loadError);
        if (!cancelled) setError('No se pudieron cargar tus arbitrajes. Comprueba las reglas de Firestore.');
      } finally {
        if (!cancelled) setSessionsLoading(false);
      }
    };
    loadSessions();
    return () => { cancelled = true; };
  }, [user?.uid, initialSessionId]);

  const activeSessions = sessions.filter(item => item.status === 'active');
  const selectedSession = activeSessions.find(item => item.id === selectedSessionId);
  const selectedSessionOperations = selectedSession
    ? sessionOperations.filter(item => item.sessionId === selectedSession.id)
    : [];
  const sessionBalances = selectedSession
    ? calculateArbitrageSessionBalances(selectedSession, selectedSessionOperations)
    : { fiatBalance: 0, cryptoBalance: 0, nextOperationType: 'Compra', operationCount: 0 };
  const selectedSessionOperationCount = selectedSessionOperations.length;
  const isFirstSessionOperation = Boolean(selectedSession) && selectedSessionOperationCount === 0;
  const initialOperationType = selectedSession?.initialCapitalType === 'crypto' ? 'Venta' : 'Compra';
  const operationType = selectedSession
    ? (isFirstSessionOperation ? initialOperationType : (formData.operation_type || sessionBalances.lastOperationType || initialOperationType))
    : 'Compra';
  const currentOperationAmount = Number(operationType === 'Venta' ? formData.crypto_amount : formData.fiat_amount);

  useEffect(() => {
    if (!selectedSession) return;
    setFormData(previous => ({
      ...previous,
      crypto: selectedSession.crypto || 'USDT',
      fiat: selectedSession.fiat || 'EUR',
      operation_type: selectedSessionOperationCount > 0
        ? (sessionBalances.lastOperationType || (selectedSession.initialCapitalType === 'crypto' ? 'Venta' : 'Compra'))
        : (selectedSession.initialCapitalType === 'crypto' ? 'Venta' : 'Compra'),
      crypto_amount: '',
      fiat_amount: '',
      exchange_rate: '',
      fee: '0',
    }));
    setError('');
    setSuccess('');
  }, [selectedSession?.id, selectedSession?.crypto, selectedSession?.fiat, selectedSession?.initialCapitalType]);

  const exchanges = ['Binance', 'Bybit', 'OKX', 'KuCoin'];

  const handleInputChange = (field, value) => {
    setFormData((previous) => {
      const next = { ...previous, [field]: value };

      // Evita reutilizar cantidades o comisiones calculadas con otra operación/unidad.
      if (field === "operation_type" && value !== previous.operation_type) {
        next.crypto_amount = "";
        next.fiat_amount = "";
        next.exchange_rate = "";
        next.fee = "0";
      } else if (field === "crypto" && value !== previous.crypto) {
        next.crypto_amount = "";
        next.exchange_rate = "";
        if (previous.operation_type === "Compra") next.fee = "0";
      } else if (field === "fiat" && value !== previous.fiat) {
        next.fiat_amount = "";
        next.exchange_rate = "";
        if (previous.operation_type === "Venta") next.fee = "0";
      }

      return next;
    });
    if (error) setError("");
    if (success) setSuccess("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!user) {
      setError('Inicia sesión para registrar una operación.');
      return;
    }

    if (!selectedSession || selectedSession.status !== 'active') {
      setError('Selecciona un arbitraje activo antes de registrar una compra o venta.');
      return;
    }

    if (!Number.isFinite(currentOperationAmount) || currentOperationAmount <= 0) {
      setError(operationType === 'Venta'
        ? 'Introduce una cantidad de criptomoneda mayor que cero para vender.'
        : 'Introduce un importe fiat mayor que cero para comprar.');
      return;
    }

    const requiredFields = ['exchange', 'exchange_rate'];
    const missingFields = requiredFields.filter(field => !formData[field]);
    
    if (missingFields.length > 0) {
      const fieldLabels = {
        exchange: "plataforma",
        operation_type: "tipo de operación",
        crypto: "criptomoneda",
        fiat: "moneda de cotización",
        exchange_rate: "tasa de cambio",
        crypto_amount: "cantidad en cripto",
        fiat_amount: "importe en moneda de cotización",
      };
      const missingLabels = [...new Set(missingFields)].map((field) => fieldLabels[field] || field);
      setError(`Completa estos campos obligatorios: ${missingLabels.join(", ")}.`);
      return;
    }

    let calculatedAmounts;
    try {
      calculatedAmounts = calculateOperationAmounts({
        operation_type: operationType,
        amount: currentOperationAmount,
        exchange_rate: formData.exchange_rate,
        fee: formData.fee,
        crypto: formData.crypto,
        fiat: formData.fiat,
      });
    } catch (calculationError) {
      setError(calculationError.message || 'Revisa la cantidad, la tasa y la comisión.');
      return;
    }

    let timestamp;
    try {
      timestamp = parseOperationDate(operationDate);
    } catch (dateError) {
      setError(dateError.message);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const operationData = {
        order_id: formData.order_id.trim(),
        exchange: formData.exchange,
        operation_type: operationType,
        crypto: formData.crypto,
        fiat: formData.fiat,
        sessionId: selectedSession.id,
        amount: currentOperationAmount,
        sessionName: selectedSession.name,
        arbitrageType: selectedSession.strategy || 'Comercio P2P',
        ...calculatedAmounts,
        // La ganancia real solo se conoce al emparejar una venta con su coste de compra (FIFO).
        timestamp
      };

      const savedOperation = await saveOperation(user.uid, operationData);
      setSessionOperations(previous => [...previous, {
        ...operationData,
        timestamp: timestamp || new Date(),
        ...(savedOperation || {}),
        id: savedOperation?.id || ('local-' + Date.now()),
      }]);
      
      setSuccess('La operación se ha guardado correctamente.');
      setOperationDate('');
      
      setFormData({
        order_id: '',
        exchange: '',
        // Preserve the last type as a default; the user can change it for the next movement.
        operation_type: operationType,
        crypto: selectedSession.crypto || 'USDT',
        fiat: selectedSession.fiat || 'EUR',
        crypto_amount: '',
        fiat_amount: '',
        exchange_rate: '',
        fee: '0'
      });

    } catch (err) {
      console.error('Error al guardar la operación:', err);
      setError(err?.message || 'Error al guardar la operación. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const crypto = selectedSession?.crypto || 'USDT';
  const fiat = selectedSession?.fiat || 'EUR';
  const isSale = operationType === 'Venta';
  const hasCapital = Number(selectedSession?.initialCapital) > 0;
  let balancesAfter = null;
  let previewAmountCrypto = null;
  let previewAmountFiat = null;
  const previewFee = formData.fee === '' ? 0 : Number(formData.fee);
  const previewFeeCurrency = operationType === 'Venta' ? (selectedSession?.fiat || formData.fiat) : (selectedSession?.crypto || formData.crypto);
  try {
    if (selectedSession && Number(formData.exchange_rate) > 0 && Number.isFinite(currentOperationAmount) && currentOperationAmount > 0) {
      const preview = calculateOperationAmounts({
        operation_type: operationType,
        amount: currentOperationAmount,
        exchange_rate: formData.exchange_rate,
        fee: formData.fee,
        crypto: selectedSession.crypto || 'USDT',
        fiat: selectedSession.fiat || 'EUR',
      });
      previewAmountCrypto = preview.crypto_amount;
      previewAmountFiat = preview.fiat_amount;
      balancesAfter = calculateArbitrageSessionBalances(selectedSession, [
        ...selectedSessionOperations,
        { ...preview, operation_type: operationType, crypto, fiat, sessionId: selectedSession.id },
      ]);
    }
  } catch {
    // A partial form must never look like a valid financial calculation.
  }

  if (sessionsLoading) {
    return <div className="jjx-screen p-10 text-center text-gray-300" role="status">Cargando arbitrajes…</div>;
  }

  if (!activeSessions.length) {
    return (
      <div className="jjx-screen p-4 md:p-8">
        <div className="mx-auto max-w-6xl space-y-5">
          <header className="jjx-page-head"><div><h1><DocumentTextIcon aria-hidden="true" />Registrar operación</h1><p>Registra compras y ventas dentro de un arbitraje.</p></div></header>
          <div className="jjx-empty">
          <span className="jjx-tile"><BoltIcon aria-hidden="true" /></span>
          <strong>Aún no tienes un arbitraje</strong>
          <p>Primero crea un arbitraje. Las compras y ventas se guardarán dentro de ese espacio y no se mezclarán con otros pares de monedas.</p>
          {error && <p role="alert" className="text-sm text-loss">{error}</p>}
          <button type="button" onClick={onOpenArbitrages} className="jjx-btn jjx-btn-primary mt-2">Crear mi primer arbitraje</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="jjx-screen p-4 md:p-6">
      <div className="mx-auto max-w-6xl">
        <header className="jjx-page-head">
          <div>
            <h1><DocumentTextIcon aria-hidden="true" />Registrar operación</h1>
            <p>Anota una compra o una venta. No se envía ninguna orden al exchange.</p>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="operation-layout">
          <div className="jjx-panel operation-form">
            <fieldset disabled={loading}>
              <legend><DocumentTextIcon aria-hidden="true" />Operación</legend>
              <div className="is-wide">
                <div className="operation-side" role="group" aria-label="Tipo de operación">
                  <TabIndicator />
                  {["Compra", "Venta"].map((side) => (
                    <button key={side} type="button" data-side={side} aria-pressed={operationType === side} disabled={loading || isFirstSessionOperation} onClick={() => handleInputChange("operation_type", side)}>{side}</button>
                  ))}
                </div>
                {isFirstSessionOperation && (
                  <p className="operation-hint">
                    {isSale
                      ? `Este arbitraje empieza con ${crypto}, así que la primera operación es una venta.`
                      : `Este arbitraje empieza con ${fiat}, así que la primera operación es una compra.`}
                  </p>
                )}
              </div>
              <div className="operation-field">
                <Label htmlFor="active-arbitrage">Arbitraje</Label>
                <select id="active-arbitrage" value={selectedSessionId} onChange={event => setSelectedSessionId(event.target.value)} className="jjx-select">
                  {activeSessions.map(item => <option key={item.id} value={item.id}>{item.name} · {item.fiat || 'EUR'} / {item.crypto || 'USDT'}</option>)}
                </select>
              </div>
              <div className="operation-field">
                <Label id="exchange-label" htmlFor="exchange">Plataforma</Label>
                <Select value={formData.exchange} onValueChange={(value) => handleInputChange('exchange', value)} disabled={loading}>
                  <SelectTrigger id="exchange" aria-labelledby="exchange-label">
                    <SelectValue placeholder="Selecciona plataforma" />
                  </SelectTrigger>
                  <SelectContent>
                    {exchanges.map(exchange => <SelectItem key={exchange} value={exchange}>{exchange}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </fieldset>

            <fieldset disabled={loading}>
              <legend><CoinsIcon aria-hidden="true" />Importes</legend>
              {isSale ? (
                <div className="operation-field">
                  <Label htmlFor="crypto_amount">Cantidad que vendes ({crypto})</Label>
                  <Input id="crypto_amount" type="number" inputMode="decimal" min="0" step="any" placeholder="Ej. 30" value={formData.crypto_amount} onChange={e => handleInputChange('crypto_amount', e.target.value)} required />
                </div>
              ) : (
                <div className="operation-field">
                  <Label htmlFor="fiat_amount">Importe que pagas ({fiat})</Label>
                  <Input id="fiat_amount" type="number" inputMode="decimal" min="0" step="any" placeholder="Ej. 50" value={formData.fiat_amount} onChange={e => handleInputChange('fiat_amount', e.target.value)} required />
                </div>
              )}
              <div className="operation-field">
                <Label htmlFor="exchange_rate">Tasa de cambio ({fiat} por {crypto})</Label>
                <Input id="exchange_rate" type="number" inputMode="decimal" min="0" step="any" placeholder="0.00" value={formData.exchange_rate} onChange={(e) => handleInputChange('exchange_rate', e.target.value)} />
              </div>
            </fieldset>

            <fieldset disabled={loading}>
              <legend><TagIcon aria-hidden="true" />Detalles <span>opcionales</span></legend>
              <div className="operation-field is-wide">
                <Label htmlFor="operation_date">Fecha y hora de la operación</Label>
                <Input id="operation_date" type="datetime-local" min="2009-01-01T00:00" max={toLocalInputValue()} value={operationDate || toLocalInputValue()} onChange={(e) => { setOperationDate(e.target.value); setError(''); setSuccess(''); }} aria-describedby="operation-date-hint" />
                <p id="operation-date-hint" className="operation-hint">Cámbiala solo si anotas una operación atrasada.</p>
              </div>
              <div className="operation-field">
                <Label htmlFor="fee">Comisión ({isSale ? fiat : crypto})</Label>
                <Input id="fee" type="number" inputMode="decimal" min="0" step={isSale ? '0.01' : '0.00000001'} placeholder="0.00" value={formData.fee} onChange={(e) => handleInputChange('fee', e.target.value)} aria-describedby="fee-hint" />
                <p id="fee-hint" className="operation-hint">Importe fijo, no porcentaje. Se resta de lo que recibes.</p>
              </div>
              <div className="operation-field">
                <Label htmlFor="order_id">Número de orden</Label>
                <Input id="order_id" type="text" autoComplete="off" placeholder="ID de la orden" value={formData.order_id} onChange={(e) => handleInputChange('order_id', e.target.value)} />
              </div>
            </fieldset>
          </div>

          <aside className="jjx-panel operation-context" aria-label="Resumen de la operación">
            <section className="operation-preview" aria-labelledby="operation-preview-title">
              <h2 id="operation-preview-title">{isSale ? 'Vas a recibir' : 'Vas a comprar'}</h2>
              <p className={"operation-total" + (balancesAfter ? "" : " is-empty")}>
                {isSale
                  ? formatFiatAmount(previewAmountFiat ?? 0)
                  : formatCryptoAmount(previewAmountCrypto ?? 0, crypto)} <span>{isSale ? fiat : crypto}</span>
              </p>
              <dl className="jjx-leaders">
                <div><dt>{isSale ? 'Vendes' : 'Pagas'}</dt><dd>{isSale
                  ? (Number.isFinite(previewAmountCrypto) ? formatCryptoAmount(previewAmountCrypto, crypto) + ' ' + crypto : '—')
                  : (Number.isFinite(previewAmountFiat) ? formatFiatAmount(previewAmountFiat) + ' ' + fiat : '—')}</dd></div>
                <div><dt>Comisión</dt><dd>{isSale ? formatFiatAmount(previewFee) : formatCryptoAmount(previewFee, crypto)} {previewFeeCurrency || 'unidad'}</dd></div>
              </dl>
            </section>

            <section className="operation-balances" aria-labelledby="operation-balances-title">
              <h3 id="operation-balances-title">{hasCapital ? 'Saldo del arbitraje' : 'Flujo del arbitraje'}</h3>
              <dl>
                {[[fiat, sessionBalances.fiatBalance, balancesAfter?.fiatBalance, formatFiatAmount], [crypto, sessionBalances.cryptoBalance, balancesAfter?.cryptoBalance, formatCryptoAmount]].map(([currency, before, after, format]) => (
                  <div key={currency}>
                    <dt>{currency}</dt>
                    <dd>
                      <span className={after === undefined ? '' : 'is-before'}>{after !== undefined && <span className="sr-only">Ahora </span>}{format(before, currency)}</span>
                      {after !== undefined && <strong><span aria-hidden="true">→ </span><span className="sr-only">Después </span>{format(after, currency)}</strong>}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="operation-hint">Según lo registrado; no es el saldo real de tu exchange.</p>
            </section>

            {error && <Alert className="jjx-notice jjx-notice-loss"><AlertDescription>{error}</AlertDescription></Alert>}
            {success && <Alert role="status" aria-live="polite" className="jjx-notice jjx-notice-gain"><DrawnCheck /><AlertDescription>{success}</AlertDescription></Alert>}

            <Button type="submit" disabled={loading} className="w-full jjx-btn-primary">
              {loading ? <><span className="jjx-spinner" aria-hidden="true" /> Guardando…</> : <><PlusCircleIcon aria-hidden="true" /> Guardar operación</>}
            </Button>
          </aside>
        </form>
      </div>
    </div>
  );
};

export default Operations;