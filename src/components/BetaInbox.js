import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { ArrowPathIcon } from "./ui/icons";

const CATEGORY_LABELS = { error: "Algo falla", idea: "Idea", opinion: "Opinión" };
const SECTION_LABELS = {
  dashboard: "Resumen", operations: "Registrar", history: "Historial", sessions: "Arbitrajes",
  simulator: "Simulador", profile: "Perfil", "página": "General",
  "datos:operations": "Carga de operaciones", "datos:sessions": "Carga de arbitrajes",
};
const when = (value) => {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" });
};
const join = (...parts) => parts.filter(Boolean).join(" · ");

// Only the owner reaches this section, and the server checks it again.
export default function BetaInbox() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", feedback: [], errors: [] });

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: "" }));
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/sessions/beta-inbox", {
        headers: { Authorization: "Bearer " + token }, cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "");
      setState({ loading: false, error: "", feedback: payload.feedback || [], errors: payload.errors || [] });
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: error instanceof TypeError || !error?.message ? "No se pudo abrir el buzón. Comprueba la conexión." : error.message,
      }));
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const { loading, error, feedback, errors } = state;
  return (
    <>
      {error && <div role="alert" className="jjx-notice jjx-notice-loss">{error}</div>}
      <section className="profile-surface jjx-panel beta-inbox" aria-labelledby="inbox-feedback" aria-busy={loading}>
        <div className="beta-inbox-head">
          <h2 id="inbox-feedback">Opiniones</h2>
          <button type="button" className="jjx-button-secondary" onClick={load} disabled={loading}>
            <ArrowPathIcon className="h-4 w-4" aria-hidden="true" /> {loading ? "Cargando…" : "Actualizar"}
          </button>
        </div>
        {!feedback.length && !loading && !error && <p className="beta-inbox-empty">Todavía no hay opiniones. Aparecerán aquí cuando alguien pulse «Enviar opinión».</p>}
        <ul>
          {feedback.map((item) => (
            <li key={item.id}>
              <strong>{CATEGORY_LABELS[item.category] || "Opinión"}</strong>
              <p>{item.message}</p>
              <small>{join(item.email, SECTION_LABELS[item.section], when(item.createdAt))}</small>
            </li>
          ))}
        </ul>
      </section>
      <section className="profile-surface jjx-panel beta-inbox" aria-labelledby="inbox-errors">
        <div className="beta-inbox-head"><h2 id="inbox-errors">Errores de la web</h2></div>
        {!errors.length && !loading && !error && <p className="beta-inbox-empty">Ningún error registrado.</p>}
        <ul>
          {errors.map((item) => (
            <li key={item.id}>
              <strong>{item.count === 1 ? "1 vez" : item.count + " veces"}</strong>
              <p>{item.message}</p>
              <small>{join(SECTION_LABELS[item.section] || item.section, when(item.lastSeenAt), item.device)}</small>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
