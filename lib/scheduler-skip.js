// Background P2P syncs run on a schedule, but each account only needs a fresh
// sync every so often. Skipping accounts attempted recently uses data the
// scheduler query already returned, so it costs no extra Firestore reads.
const BACKGROUND_SYNC_INTERVAL_MS = 30 * 60 * 1000;

function getSchedulerSkipReason(outcome) {
  const statusCode = Number(outcome?.statusCode);
  const message = String(outcome?.body?.error || "");

  if (statusCode === 409 && /ya hay una sincronización.*en curso/i.test(message)) {
    return "sync_in_progress";
  }
  if (statusCode === 429 && /has solicitado una sincronización hace muy poco/i.test(message)) {
    return "recent_sync_cooldown";
  }
  return "";
}

function isDueForBackgroundSync(data, now = Date.now(), intervalMs = BACKGROUND_SYNC_INTERVAL_MS) {
  const lastAttempt = Date.parse(data?.lastSyncAttemptAt || "");
  if (!Number.isFinite(lastAttempt)) return true;
  // A future timestamp would otherwise pause the account forever.
  if (lastAttempt > now) return true;
  return now - lastAttempt >= intervalMs;
}

module.exports = { BACKGROUND_SYNC_INTERVAL_MS, getSchedulerSkipReason, isDueForBackgroundSync };
