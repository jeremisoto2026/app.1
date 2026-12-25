// Closed-beta capacity for exchange connections.
//
// Background sync can refresh up to 24 accounts per exchange in each run on the
// free infrastructure. The beta stays below that, so new connections stop at a fixed number of
// spots. An account that is already connected can always reconnect or update
// its keys. Set BETA_MAX_CONNECTIONS_PER_EXCHANGE to 0 to remove the limit.
const { HttpError } = require("./payments");

const DEFAULT_MAX_CONNECTIONS_PER_EXCHANGE = 15;
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

function getBetaConnectionLimit(env = process.env) {
  const raw = env.BETA_MAX_CONNECTIONS_PER_EXCHANGE;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return DEFAULT_MAX_CONNECTIONS_PER_EXCHANGE;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.floor(value);
}

function isActiveConnection(document) {
  return Boolean(
    document?.uid &&
    document.data?.connectionStatus === "connected" &&
    document.data?.encryptedCredentials
  );
}

async function countActiveConnections(listConnected) {
  let count = 0;
  let cursor = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const documents = await listConnected({ startAfter: cursor, limit: PAGE_SIZE });
    count += documents.filter(isActiveConnection).length;
    if (documents.length < PAGE_SIZE) return count;
    cursor = documents[documents.length - 1].name;
  }
  return count;
}

// Counting scans every integration document. Reuse a recent count so repeated
// connection attempts cannot burn through the daily Firestore read quota.
const COUNT_CACHE_MS = 60 * 1000;
const countCache = new Map();

async function getCachedActiveConnections(exchangeName, listConnected, now = Date.now()) {
  const cached = countCache.get(exchangeName);
  if (cached && now - cached.at < COUNT_CACHE_MS) return cached.count;
  const count = await countActiveConnections(listConnected);
  countCache.set(exchangeName, { count, at: now });
  return count;
}

async function assertBetaCapacity({ uid, exchangeName, listConnected, existing, env = process.env }) {
  const limit = getBetaConnectionLimit(env);
  if (limit === null) return;
  if (existing?.data?.connectionStatus === "connected") return;

  const active = await getCachedActiveConnections(exchangeName, listConnected);
  if (active >= limit) {
    throw new HttpError(
      403,
      "La beta de JJXCAPITAL ha completado las " + limit + " plazas de conexión con " + exchangeName +
      ". Puedes seguir registrando operaciones a mano; te avisaremos cuando abramos más plazas."
    );
  }
  // This connection takes a spot; count it so the cache never under-counts.
  countCache.set(exchangeName, { count: active + 1, at: countCache.get(exchangeName)?.at ?? Date.now() });
  return { uid, active, limit };
}

function resetBetaCapacityCache() {
  countCache.clear();
}

module.exports = {
  DEFAULT_MAX_CONNECTIONS_PER_EXCHANGE,
  getBetaConnectionLimit,
  countActiveConnections,
  assertBetaCapacity,
  resetBetaCapacityCache,
};
