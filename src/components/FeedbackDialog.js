import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { CheckCircleIcon } from "./ui/icons";
import { TabIndicator } from "./ui/motion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

const MAX_LENGTH = 2000;
const CATEGORIES = [
  { id: "error", label: "Algo falla", hint: "¿Qué estabas haciendo y qué ha pasado?" },
  { id: "idea", label: "Una idea", hint: "¿Qué te gustaría poder hacer?" },
  { id: "opinion", label: "Opinión", hint: "¿Qué te gusta y qué no te convence?" },
];

export default function FeedbackDialog({ open, onOpenChange, section }) {
  const { user } = useAuth();
  const [category, setCategory] = useState("opinion");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const changeOpen = (next) => {
    if (next) { setSent(false); setError(""); }
    onOpenChange(next);
  };

  const send = async (event) => {
    event.preventDefault();
    if (sending) return;
    if (message.trim().length < 3) {
      setError("Escribe tu opinión antes de enviarla.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/sessions/feedback", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ category, message: message.trim(), section }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "");
      setMessage("");
      setSent(true);
    } catch (sendError) {
      // The text stays in the box, so nothing has to be written again.
      setError(sendError instanceof TypeError || !sendError?.message
        ? "No se pudo enviar. Comprueba la conexión e inténtalo de nuevo."
        : sendError.message);
    } finally {
      setSending(false);
    }
  };

  const current = CATEGORIES.find(({ id }) => id === category);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="jjx-edit-dialog sm:max-w-[520px] bg-panel border border-rule text-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-white">{sent ? "Opinión enviada" : "Enviar opinión"}</DialogTitle>
          <DialogDescription className="text-gray-400">
            {sent ? "Gracias. La leeremos para mejorar JJXCAPITAL." : "Cuéntanos qué falla o qué mejorarías. No escribas contraseñas ni claves de API."}
          </DialogDescription>
        </DialogHeader>
        {sent ? (
          <div className="feedback-sent">
            <CheckCircleIcon aria-hidden="true" />
            <div className="feedback-actions">
              <button type="button" className="jjx-button-secondary" onClick={() => setSent(false)}>Enviar otra</button>
              <button type="button" className="jjx-button-primary" onClick={() => changeOpen(false)}>Cerrar</button>
            </div>
          </div>
        ) : (
          <form className="feedback-form" onSubmit={send}>
            <div className="operation-side is-neutral feedback-kinds" role="group" aria-label="Tipo de mensaje">
              <TabIndicator />
              {CATEGORIES.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>{label}</button>
              ))}
            </div>
            <div className="operation-field">
              <label htmlFor="feedback-message">{current.hint}</label>
              <textarea
                id="feedback-message"
                className="jjx-input feedback-text"
                rows={5}
                maxLength={MAX_LENGTH}
                value={message}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "feedback-error" : undefined}
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>
            {error && <div id="feedback-error" role="alert" className="jjx-notice jjx-notice-loss">{error}</div>}
            <div className="feedback-actions">
              <button type="button" className="jjx-button-secondary" onClick={() => changeOpen(false)}>Cancelar</button>
              <button type="submit" className="jjx-button-primary" disabled={sending}>{sending ? "Enviando…" : "Enviar"}</button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
