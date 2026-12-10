const { getSchedulerSkipReason, isDueForBackgroundSync, BACKGROUND_SYNC_INTERVAL_MS } = require("../lib/scheduler-skip");

describe("getSchedulerSkipReason", () => {
  test.each([
    [409, "Ya hay una sincronización de Binance en curso. Espera unos segundos.", "sync_in_progress"],
    [409, "Ya hay una sincronización de Bybit en curso. Espera unos segundos.", "sync_in_progress"],
    [429, "Has solicitado una sincronización hace muy poco. Espera unos segundos antes de volver a intentarlo.", "recent_sync_cooldown"],
  ])("treats expected sync contention as a skip", (statusCode, error, expected) => {
    expect(getSchedulerSkipReason({ statusCode, body: { error } })).toBe(expected);
  });

  test.each([
    [429, "Bybit ha limitado las consultas. Espera antes de volver a sincronizar."],
    [500, "No se pudo acceder al historial."],
    [503, "Firestore no está disponible."],
  ])("keeps real integration and server failures as errors", (statusCode, error) => {
    expect(getSchedulerSkipReason({ statusCode, body: { error } })).toBe("");
  });
});

describe("isDueForBackgroundSync", () => {
  const now = Date.parse("2026-12-10T12:00:00.000Z");

  test("syncs accounts that were never attempted or attempted long ago", () => {
    expect(isDueForBackgroundSync({}, now)).toBe(true);
    expect(isDueForBackgroundSync({ lastSyncAttemptAt: new Date(now - BACKGROUND_SYNC_INTERVAL_MS).toISOString() }, now)).toBe(true);
  });

  test("skips accounts attempted within the interval", () => {
    expect(isDueForBackgroundSync({ lastSyncAttemptAt: new Date(now - 60_000).toISOString() }, now)).toBe(false);
  });

  test("does not pause an account with a future timestamp forever", () => {
    expect(isDueForBackgroundSync({ lastSyncAttemptAt: new Date(now + 60_000).toISOString() }, now)).toBe(true);
  });
});
