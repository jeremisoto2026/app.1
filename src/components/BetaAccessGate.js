import React, { useCallback, useEffect, useState } from "react";
import { sendEmailVerification } from "firebase/auth";
import { ArrowPathIcon, ArrowRightOnRectangleIcon, EnvelopeIcon } from "@heroicons/react/24/outline";

// Invite-only beta: the server decides from systemConfig/betaAccess in Firestore.
// When the check itself fails, the app opens and the server endpoints still
// refuse uninvited accounts, so an outage never locks invited users out.
async function fetchBetaAccess(user, forceRefresh = false) {
  const token = await user.getIdToken(forceRefresh);
  const response = await fetch("/api/sessions/beta-access", {
    method: "GET",
    headers: { Authorization: "Bearer " + token },
    cache: "no-store",
  });
  if (!response.ok) return { allowed: true, status: "unavailable" };
  const payload = await response.json().catch(() => ({}));
  return { allowed: payload.allowed !== false, status: payload.status || "open" };
}

export default function BetaAccessGate({ user, onSignOut, children }) {
  const [access, setAccess] = useState({ allowed: null, status: "checking" });
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");

  const check = useCallback(async (forceRefresh = false) => {
    setChecking(true);
    try {
      if (forceRefresh && typeof user.reload === "function") await user.reload();
      setAccess(await fetchBetaAccess(user, forceRefresh));
    } catch {
      setAccess({ allowed: true, status: "unavailable" });
    } finally {
      setChecking(false);
    }
  }, [user]);

  useEffect(() => {
    setMessage("");
    check(false);
  }, [check]);

  if (access.allowed === null) {
    return (
      <main className="jjx-beta-gate" aria-busy="true">
        <span className="jjx-spinner" aria-label="Comprobando acceso" />
      </main>
    );
  }
  if (access.allowed) return children;

  const needsVerification = access.status === "verify_email";
  const sendVerification = async () => {
    try {
      await sendEmailVerification(user);
      setMessage("Te hemos enviado un correo de verificación. Ábrelo y después pulsa «Ya lo verifiqué».");
    } catch {
      setMessage("No se pudo enviar el correo ahora. Espera un minuto y vuelve a intentarlo.");
    }
  };

  return (
    <main className="jjx-beta-gate">
      <section className="jjx-beta-gate-card" aria-labelledby="beta-gate-title">
        <img className="jjx-beta-gate-mark" src={`${process.env.PUBLIC_URL}/jjxcapital-mark.svg`} alt="" />
        <span className="jjx-eyebrow">BETA PRIVADA</span>
        <h1 id="beta-gate-title">{needsVerification ? "Verifica tu correo" : "Estás en la lista de espera"}</h1>
        <p>
          {needsVerification
            ? "Tu correo está invitado. Para proteger tu cuenta, confirma que es tuyo antes de entrar."
            : "JJXCAPITAL está en beta privada con plazas limitadas. Te avisaremos en cuanto tu correo tenga acceso."}
        </p>
        <p className="jjx-beta-gate-email"><EnvelopeIcon aria-hidden="true" /> {user.email}</p>
        {message && <p className="jjx-beta-gate-message" role="status">{message}</p>}
        <div className="jjx-beta-gate-actions">
          {needsVerification && (
            <button type="button" className="jjx-btn jjx-btn-primary jjx-btn-block" onClick={sendVerification}>
              Enviar correo de verificación
            </button>
          )}
          <button type="button" className="jjx-btn jjx-btn-secondary jjx-btn-block" onClick={() => check(true)} disabled={checking}>
            <ArrowPathIcon aria-hidden="true" /> {needsVerification ? "Ya lo verifiqué" : "Comprobar de nuevo"}
          </button>
          <button type="button" className="jjx-btn jjx-btn-ghost jjx-btn-block" onClick={onSignOut}>
            <ArrowRightOnRectangleIcon aria-hidden="true" /> Cerrar sesión
          </button>
        </div>
      </section>
    </main>
  );
}
