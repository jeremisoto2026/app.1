// Closed-beta capacity for exchange connections.
//
// Background sync keeps about 16 accounts per exchange fresh every 30 minutes
// on the free infrastructure, so new connections stop at a fixed number of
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

async function assertBetaCapacity({ uid, exchangeName, listConnected, existing, env = process.env }) {
  const limit = getBetaConnectionLimit(env);
  if (limit === null) return;
  if (existing?.data?.connectionStatus === "connected") return;

  const active = await countActiveConnections(listConnected);
  if (active >= limit) {
    throw new HttpError(
      403,
      "La beta de JJXCAPITAL ha completado las " + limit + " plazas de conexión con " + exchangeName +
      ". Puedes seguir registrando operaciones a mano; te avisaremos cuando abramos más plazas."
    );
  }
  return { uid, active, limit };
}

module.exports = {
  DEFAULT_MAX_CONNECTIONS_PER_EXCHANGE,
  getBetaConnectionLimit,
  countActiveConnections,
  assertBetaCapacity,
};
