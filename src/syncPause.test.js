const {
  CREDENTIALS_PAUSE_MS, RATE_LIMIT_PAUSE_MS, getSyncPauseFields, isAutoSyncPaused, isRateLimited,
} = require("../lib/sync-pause");
const { isDueForBackgroundSync, getNextSchedulerStep, BACKGROUND_SYNC_INTERVAL_MS } = require("../lib/scheduler-skip");

const now = Date.parse("2026-12-25T12:00:00.000Z");

describe("pauses after an exchange refuses a request", () => {
  test.each([[401, CREDENTIALS_PAUSE_MS], [429, RATE_LIMIT_PAUSE_MS], [451, CREDENTIALS_PAUSE_MS]])(
    "HTTP %s stops automatic syncs until the pause ends", (status, pause) => {
      const data = getSyncPauseFields(status, now);
      expect(isAutoSyncPaused(data, now + pause - 1)).toBe(true);
      expect(isDueForBackgroundSync(data, now + pause - 1)).toBe(false);
      expect(isAutoSyncPaused(data, now + pause)).toBe(false);
      expect(isDueForBackgroundSync(data, now + pause)).toBe(true);
    });

  test("other failures do not pause", () => {
    expect(isAutoSyncPaused(getSyncPauseFields(503, now), now)).toBe(false);
    expect(isAutoSyncPaused(getSyncPauseFields(null, now), now)).toBe(false);
  });

  test("only a rate limit stops the manual button", () => {
    expect(isRateLimited(getSyncPauseFields(429, now), now)).toBe(true);
    expect(isRateLimited(getSyncPauseFields(401, now), now)).toBe(false);
  });

  test("ignores corrupt dates", () => {
    expect(isAutoSyncPaused({ syncPausedUntil: "2099-01-01T00:00:00Z" }, now)).toBe(false);
    expect(isAutoSyncPaused({ syncPausedUntil: "nope" }, now)).toBe(false);
  });
});

describe("background schedule", () => {
  test("an attempt that ended seconds after its run is due again 30 minutes later, not 45", () => {
    const lastSyncAttemptAt = new Date(now + 20_000).toISOString();
    expect(isDueForBackgroundSync({ lastSyncAttemptAt }, now + BACKGROUND_SYNC_INTERVAL_MS)).toBe(true);
    expect(isDueForBackgroundSync({ lastSyncAttemptAt }, now + BACKGROUND_SYNC_INTERVAL_MS / 2)).toBe(false);
  });

  test("only asks for another call when due accounts or pages are left", () => {
    const page = [{ name: "a" }, { name: "b" }, { name: "c" }];
    const step = (eligible, processed, queryLimit = 25) => getNextSchedulerStep({ page, eligible, processed, queryLimit });
    expect(step([page[0], page[2]], 1)).toEqual({ hasMore: true, nextCursor: "a" });
    expect(step([page[0]], 1)).toEqual({ hasMore: false, nextCursor: null });
    expect(step([], 0)).toEqual({ hasMore: false, nextCursor: null });
    expect(step([page[0]], 1, 3)).toEqual({ hasMore: true, nextCursor: "c" });
  });
});
