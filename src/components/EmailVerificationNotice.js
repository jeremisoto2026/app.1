import React, { useEffect, useState } from "react";
import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { useAuth } from "../contexts/AuthContext";

const EmailVerificationNotice = () => {
  const { user, emailVerified, sendVerificationEmail, refreshEmailVerification } = useAuth();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const pending = Boolean(user) && !emailVerified;

  // The link usually opens in another tab: check again when the user returns.
  useEffect(() => {
    if (!pending) return undefined;
    const check = () => { refreshEmailVerification().catch(() => {}); };
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [pending, refreshEmailVerification]);

  if (!pending) return null;

  const run = async (action) => {
    setBusy(true);
    setFeedback("");
    try {
      setFeedback(await action());
    } catch (error) {
      setFeedback(error?.code === "auth/too-many-requests"
        ? "Has pedido demasiados correos. Espera unos minutos antes de volver a intentarlo."
        : "No se pudo completar la solicitud. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const resend = () => run(async () => {
    await sendVerificationEmail();
    return "Te hemos enviado un nuevo enlace. Revisa también la carpeta de spam.";
  });
  const check = () => run(async () => (await refreshEmailVerification())
    ? ""
    : "Tu correo todavía no aparece como verificado. Abre el enlace que te enviamos.");

  return (
    <section className="jjx-notice jjx-notice-caution jjx-verify-notice" aria-label="Verificación de correo">
      <EnvelopeIcon aria-hidden="true" />
      <div>
        <p>Verifica tu correo <strong>{user.email}</strong> para poder conectar Binance o Bybit.</p>
        <p role="status">{feedback}</p>
        <div className="jjx-verify-actions">
          <button type="button" className="jjx-link" disabled={busy} onClick={resend}>Reenviar correo</button>
          <button type="button" className="jjx-link" disabled={busy} onClick={check}>Ya lo he verificado</button>
        </div>
      </div>
    </section>
  );
};

export default EmailVerificationNotice;
