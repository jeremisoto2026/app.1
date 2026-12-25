// Sends browser errors to the owner's inbox, so a tester does not have to
// explain a failure. The server removes emails and long codes before storing.
import { auth } from "../firebase";

const MAX_REPORTS_PER_VISIT = 5;
const IGNORED = [
  /failed to fetch/i, /networkerror/i, /load failed/i, /network request failed/i,
  /resizeobserver loop/i, /^script error\.?$/i, /auth\/network-request-failed/i,
];
const sent = new Set();

export async function reportError(error, section = "") {
  try {
    const message = String(error?.message || error || "").slice(0, 500);
    const detail = String(error?.stack || "").slice(0, 3000);
    const user = auth?.currentUser;
    if (!message || !user || error?.code === "unavailable") return;
    if (IGNORED.some((pattern) => pattern.test(message)) || /(chrome|moz|safari-web)-extension:/.test(detail)) return;
    const key = section + "|" + message;
    if (sent.has(key) || sent.size >= MAX_REPORTS_PER_VISIT) return;
    sent.add(key);
    const token = await user.getIdToken();
    await fetch("/api/sessions/report-error", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ message, detail, section }),
      keepalive: true,
    });
  } catch {
    // A failed report must never cause another error.
  }
}

export function installErrorReporting() {
  window.addEventListener("error", (event) => { void reportError(event.error || event.message, "página"); });
  window.addEventListener("unhandledrejection", (event) => { void reportError(event.reason, "página"); });
}
