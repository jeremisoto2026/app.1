const {
  HttpError,
  sendJson,
  requirePost,
  requireFirebaseUser,
  getDocument,
  commitWrites,
  createWrite,
  errorResponse,
  listConnectedBinanceP2PIntegrations,
} = require("../../../lib/payments");
const { assertBetaCapacity } = require("../../../lib/beta-capacity");
const { requireVerifiedEmail } = require("../../../lib/verified-email");
const { NO_PAUSE } = require("../../../lib/sync-pause");
const { assertBetaAccess } = require("../../../lib/beta-access");
const {
  encryptCredentials,
  verifyCredentials,
} = require("../../../lib/binance-p2p");

const INTEGRATION_PATH = (uid) => "users/" + uid + "/privateIntegrations/binanceP2P";

module.exports = async function connectBinanceP2P(req, res) {
  if (process.env.VERCEL_ENV === "preview") {
    return sendJson(res, 403, {
      error: "Las conexiones P2P de Binance y Bybit están deshabilitadas en Preview. No introduzcas ni envíes credenciales reales en este entorno.",
    });
  }

  // Bybit is routed through this existing function to respect Vercel Hobby's 12-function cap.
  // Requests without provider=bybit keep the original Binance code path untouched.
  try {
    const requestUrl = new URL(String(req.url || "/"), "https://jjxcapital.internal");
    if (requestUrl.searchParams.get("provider") === "bybit") {
      return require("../../../lib/bybit-p2p-api").connect(req, res);
    }
  } catch {
    return sendJson(res, 400, { error: "La solicitud de integración no es válida." });
  }

  if (!requirePost(req, res)) return;
  try {
    const claims = await requireFirebaseUser(req);
    requireVerifiedEmail(claims);
    await assertBetaAccess(claims);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const credentials = {
      apiKey: String(body.apiKey || "").trim(),
      apiSecret: String(body.apiSecret || "").trim(),
    };

    // Validate server-side encryption configuration before making an external request.
    const encryptedCredentials = encryptCredentials(credentials);
    const guardPath = "users/" + claims.sub + "/privateIntegrations/binanceP2PConnectGuard";
    const guard = await getDocument(guardPath);
    const lastAttempt = guard?.data?.lastAttemptAt ? new Date(guard.data.lastAttemptAt).getTime() : 0;
    if (Number.isFinite(lastAttempt) && lastAttempt > 0 && Date.now() - lastAttempt < 5000) {
      throw new HttpError(429, "Espera unos segundos antes de volver a verificar las credenciales.");
    }
    await commitWrites([createWrite(guardPath, { lastAttemptAt: new Date() }, guard?.updateTime
      ? { updateTime: guard.updateTime }
      : { exists: false })]);
    await verifyCredentials(credentials);
    await assertBetaCapacity({
      uid: claims.sub,
      exchangeName: "Binance",
      listConnected: listConnectedBinanceP2PIntegrations,
      existing: await getDocument(INTEGRATION_PATH(claims.sub)),
    });

    const path = INTEGRATION_PATH(claims.sub);
    const existing = await getDocument(path);
    const now = new Date();
    const existingLockExpiry = existing?.data?.syncLockExpiresAt
      ? new Date(existing.data.syncLockExpiresAt).getTime()
      : 0;
    if (existing?.data?.syncLockId && Number.isFinite(existingLockExpiry) && existingLockExpiry > now.getTime()) {
      throw new HttpError(409, "Hay una sincronización de Binance en curso. Espera a que termine antes de actualizar la conexión.");
    }
    const fields = {
      encryptedCredentials,
      connectionStatus: "connected",
      apiKeyHint: credentials.apiKey.slice(-4),
      connectedAt: now,
      lastVerifiedAt: now,
      readOnlyVerifiedAt: now,
      initialBackfillComplete: false,
      backfillStartTimestamp: now.getTime(),
      backfillEndTimestamp: now.getTime(),
      nextBuyPage: 1,
      nextSellPage: 1,
      pendingWindowStart: null,
      pendingWindowEnd: null,
      pendingNextBuyPage: null,
      pendingNextSellPage: null,
      lastSyncAt: null,
      lastSyncAttemptAt: null,
      lastSyncStatus: null,
      lastSyncError: null,
      ...NO_PAUSE,
      lastImportedCount: 0,
      syncLockId: null,
      syncLockExpiresAt: new Date(0),
    };
    await commitWrites([createWrite(path, fields, existing?.updateTime
      ? { updateTime: existing.updateTime }
      : { exists: false })]);

    return sendJson(res, 200, {
      connected: true,
      apiKeyHint: credentials.apiKey.slice(-4),
      connectedAt: now.toISOString(),
      message: "Binance está conectado en modo de solo lectura. Se importarán operaciones completadas desde este momento.",
    });
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(res, error);
    console.error("Binance P2P connect failed:", error?.message || "unknown_error");
    return sendJson(res, 500, { error: "No se pudo guardar la conexión de Binance de forma segura." });
  }
};

