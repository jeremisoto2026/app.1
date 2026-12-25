// Background P2P syncs run on a schedule, but each account only needs a fresh
// sync every so often. Skipping accounts attempted recently uses data the
// scheduler query already returned, so it costs no extra Firestore reads.
const { isAutoSyncPaused } = require("./sync-pause");

const BACKGROUND_SYNC_INTERVAL_MS = 30 * 60 * 1000;
// Runs start every 15 minutes, but an attempt is stamped when the sync ends. Without
// some slack the account is seconds short of 30 minutes and waits for 45.
const SCHEDULE_TOLERANCE_MS = 3 * 60 * 1000;
// Several accounts share one request so the Cloudflare Worker makes fewer calls.
const MAX_USERS_PER_REQUEST = 3;
// The function may run for 60 seconds. Do not start another account after this.
const START_BUDGET_MS = 12 * 1000;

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
  if (isAutoSyncPaused(data, now)) return false;
  const lastAttempt = Date.parse(data?.lastSyncAttemptAt || "");
  if (!Number.isFinite(lastAttempt)) return true;
  // A future timestamp would otherwise pause the account forever.
  if (lastAttempt > now) return true;
  return now - lastAttempt >= intervalMs - SCHEDULE_TOLERANCE_MS;
}

// Where the next request continues. Accounts that are not due are not worth
// another call, so the run ends as soon as no due account is left.
function getNextSchedulerStep({ page, eligible, processed, queryLimit }) {
  if (processed < eligible.length) {
    return { hasMore: true, nextCursor: processed ? eligible[processed - 1].name : null };
  }
  const hasMore = page.length === queryLimit;
  return { hasMore, nextCursor: hasMore ? page[page.length - 1].name : null };
}

module.exports = {
  BACKGROUND_SYNC_INTERVAL_MS,
  SCHEDULE_TOLERANCE_MS,
  MAX_USERS_PER_REQUEST,
  START_BUDGET_MS,
  getSchedulerSkipReason,
  isDueForBackgroundSync,
  getNextSchedulerStep,
};
