// Pauses after an exchange refuses a request. Retrying a rejected key or a
// rate-limited account on every run only wastes calls and can get the server
// address blocked, so automatic syncs wait and then try again on their own.
const RATE_LIMIT_PAUSE_MS = 30 * 60 * 1000;
const CREDENTIALS_PAUSE_MS = 6 * 60 * 60 * 1000;

const PAUSE_BY_STATUS = {
  401: { reason: "credentials", ms: CREDENTIALS_PAUSE_MS },
  429: { reason: "rate_limit", ms: RATE_LIMIT_PAUSE_MS },
  451: { reason: "region", ms: CREDENTIALS_PAUSE_MS },
};

const NO_PAUSE = { syncPausedUntil: null, syncPauseReason: null };

function getSyncPauseFields(statusCode, now = Date.now()) {
  const pause = PAUSE_BY_STATUS[Number(statusCode)];
  if (!pause) return { ...NO_PAUSE };
  return { syncPausedUntil: new Date(now + pause.ms), syncPauseReason: pause.reason };
}

function isAutoSyncPaused(data, now = Date.now()) {
  if (!data?.syncPausedUntil) return false;
  const until = new Date(data.syncPausedUntil).getTime();
  if (!Number.isFinite(until) || until <= now) return false;
  // A date further away than any real pause is a corrupt value: ignore it.
  return until - now <= CREDENTIALS_PAUSE_MS;
}

// The user can retry a rejected key at once, after fixing it in the exchange.
// A rate limit has to be respected by the manual button too.
function isRateLimited(data, now = Date.now()) {
  return data?.syncPauseReason === "rate_limit" && isAutoSyncPaused(data, now);
}

module.exports = {
  RATE_LIMIT_PAUSE_MS,
  CREDENTIALS_PAUSE_MS,
  NO_PAUSE,
  getSyncPauseFields,
  isAutoSyncPaused,
  isRateLimited,
};
