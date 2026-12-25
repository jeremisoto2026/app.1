import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftOnRectangleIcon, ArrowPathIcon, EnvelopeIcon } from "./ui/icons";
import { useAuth } from "../contexts/AuthContext";
import { BetaAccessContext } from "../contexts/BetaAccessContext";
import BrandMark from "./BrandMark";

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
  if (!response.ok) return { allowed: true, status: "unavailable", owner: false };
  const payload = await response.json().catch(() => ({}));
  return { allowed: payload.allowed !== false, status: payload.status || "open", owner: payload.owner === true };
}

// Someone who already had access does not wait for the check on every visit.
const REMEMBER_KEY = "jjx-beta-allowed";
const remembered = (uid) => {
  try { return Boolean(uid) && window.localStorage.getItem(REMEMBER_KEY) === uid; } catch { return false; }
};
const remember = (uid, allowed) => {
  try {
    if (allowed) window.localStorage.setItem(REMEMBER_KEY, uid);
    else window.localStorage.removeItem(REMEMBER_KEY);
  } catch { /* Private browsing: check every time. */ }
};

export default function BetaAccessGate({ user, onSignOut, children }) {
  const { sendVerificationEmail, refreshEmailVerification } = useAuth();
  const [access, setAccess] = useState(() => ({ allowed: remembered(user.uid) || null, status: "checking", owner: false }));
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");

  const check = useCallback(async (forceRefresh = false) => {
    setChecking(true);
    setMessage("");
    try {
      if (forceRefresh) await refreshEmailVerification?.();
      const result = await fetchBetaAccess(user, forceRefresh);
      setAccess(result);
      if (result.status !== "unavailable") remember(user.uid, result.allowed);
      if (forceRefresh && !result.allowed) {
        setMessage(result.status === "verify_email"
          ? "Tu correo todavía no aparece como verificado. Abre el enlace que te enviamos."
          : "Tu correo todavía no tiene invitación.");
      }
    } catch {
      setAccess({ allowed: true, status: "unavailable", owner: false });
    } finally {
      setChecking(false);
    }
  }, [user, refreshEmailVerification]);

  useEffect(() => { check(false); }, [check]);

  const context = useMemo(() => ({ owner: access.owner }), [access.owner]);

  if (access.allowed === null) {
    return (
      <main className="jjx-beta-gate" aria-busy="true">
        <span className="jjx-spinner" role="status" aria-label="Comprobando acceso" />
      </main>
    );
  }
  if (access.allowed) return <BetaAccessContext.Provider value={context}>{children}</BetaAccessContext.Provider>;

  const needsVerification = access.status === "verify_email";
  const sendVerification = async () => {
    setChecking(true);
    try {
      await sendVerificationEmail();
      setMessage("Te hemos enviado un correo. Abre el enlace y después pulsa «Ya lo he verificado». Mira también en spam.");
    } catch {
      setMessage("No se pudo enviar el correo ahora. Espera unos minutos y vuelve a intentarlo.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className="jjx-beta-gate">
      <section className="jjx-beta-gate-card" aria-labelledby="beta-gate-title">
        <span className="jjx-beta-gate-mark" aria-hidden="true"><BrandMark /></span>
        <h1 id="beta-gate-title">{needsVerification ? "Verifica tu correo" : "La beta es solo con invitación"}</h1>
        <p>
          {needsVerification
            ? "Tu correo está invitado. Confirma que es tuyo para poder entrar."
            : "Este correo todavía no está invitado. Si recibiste la invitación en otro, cierra sesión y entra con ese."}
        </p>
        <p className="jjx-beta-gate-email"><EnvelopeIcon aria-hidden="true" /> <span>{user.email}</span></p>
        <p className="jjx-beta-gate-message" role="status">{message}</p>
        <div className="jjx-beta-gate-actions">
          {needsVerification && (
            <button type="button" className="jjx-btn jjx-btn-primary jjx-btn-block" onClick={sendVerification} disabled={checking}>
              Enviar correo de verificación
            </button>
          )}
          <button type="button" className="jjx-btn jjx-btn-secondary jjx-btn-block" onClick={() => check(true)} disabled={checking}>
            <ArrowPathIcon aria-hidden="true" /> {needsVerification ? "Ya lo he verificado" : "Comprobar de nuevo"}
          </button>
          <button type="button" className="jjx-btn jjx-btn-secondary jjx-btn-block" onClick={onSignOut}>
            <ArrowLeftOnRectangleIcon aria-hidden="true" /> Cerrar sesión
          </button>
        </div>
        <a className="jjx-beta-gate-help" href="mailto:soportejjxcapital@gmail.com">Escribir a soporte</a>
      </section>
    </main>
  );
}
