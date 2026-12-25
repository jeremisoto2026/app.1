import { useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";

const INTERVAL_MS = 5 * 60 * 1000;
// An exchange that is not connected hardly ever changes: connecting it in
// Profile already starts the first sync there.
const DISCONNECTED_CHECK_MS = 30 * 60 * 1000;
const PROVIDERS = ["", "?provider=bybit"];
const API = "/api/integrations/binance-p2p/";

// Returns how long to wait before asking about this exchange again.
async function pollProvider(user, query) {
  const headers = { Authorization: "Bearer " + await user.getIdToken() };
  const statusResponse = await fetch(API + "status" + query, { method: "GET", headers, cache: "no-store" });
  if (!statusResponse.ok) return INTERVAL_MS;
  const status = await statusResponse.json().catch(() => ({}));
  if (!status.connected || !status.encryptionConfigured) return DISCONNECTED_CHECK_MS;
  if (status.autoSyncPaused) return INTERVAL_MS;
  await fetch(API + "sync" + query, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store",
  });
  return INTERVAL_MS;
}

export default function BinanceP2PAutoSync() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.uid || !user.getIdToken) return undefined;
    let stopped = false;
    let inFlight = false;
    const nextAt = PROVIDERS.map(() => 0);

    const run = async () => {
      if (stopped || inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      for (const [index, query] of PROVIDERS.entries()) {
        if (stopped || Date.now() < nextAt[index]) continue;
        const startedAt = Date.now();
        let wait = INTERVAL_MS;
        try { wait = await pollProvider(user, query); } catch {
          // Best effort: one exchange failing must not stop the other.
        }
        // A little slack, so the next timer tick is not a moment too early.
        nextAt[index] = startedAt + wait - 5000;
      }
      inFlight = false;
    };

    void run();
    const interval = window.setInterval(run, INTERVAL_MS);
    // Coming back to the tab only syncs when the last one is old enough.
    const onVisibilityChange = () => { if (document.visibilityState === "visible") void run(); };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [user?.uid]);

  return null;
}
