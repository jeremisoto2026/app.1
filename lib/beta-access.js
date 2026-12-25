// Invite-only beta access.
//
// The owner controls access from the Firebase console, with no redeploy:
// Firestore document systemConfig/betaAccess
//   enabled: true          -> only invited emails can use the app
//   emails: ["a@b.com"]    -> invited emails (case does not matter)
//   owners: ["a@b.com"]    -> always allowed, and can open the beta inbox
// Without the document, or with enabled set to false, the app stays open.
// Clients cannot read this document: firestore.rules denies every path that
// is not listed there, and only the server uses its service account here.
const {
  HttpError,
  sendJson,
  requireFirebaseUser,
  getDocument,
  errorResponse,
} = require("./payments");

const CONFIG_PATH = "systemConfig/betaAccess";
const CACHE_MS = 60 * 1000;
let cachedConfig = null;
let cachedAt = 0;

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const toEmailSet = (list) => new Set((Array.isArray(list) ? list : []).map(normalizeEmail).filter(Boolean));

async function getBetaAccessConfig(now = Date.now()) {
  if (cachedConfig && now - cachedAt < CACHE_MS) return cachedConfig;
  const document = await getDocument(CONFIG_PATH);
  const data = document?.data || {};
  cachedConfig = {
    enabled: data.enabled === true,
    emails: toEmailSet(data.emails),
    owners: toEmailSet(data.owners),
  };
  cachedAt = now;
  return cachedConfig;
}

// Only a verified address counts: anyone can register with somebody else's.
function isBetaOwner(claims = {}, config = {}) {
  const email = normalizeEmail(claims.email);
  return Boolean(email) && claims.email_verified === true && config.owners?.has(email) === true;
}

function evaluateBetaAccess(claims = {}, config = { enabled: false, emails: new Set() }) {
  if (!config.enabled) return { allowed: true, status: "open" };
  const email = normalizeEmail(claims.email);
  if (!email || (!config.emails.has(email) && !config.owners?.has(email))) return { allowed: false, status: "waitlist" };
  // An unverified address could belong to someone else who registered it first.
  if (claims.email_verified !== true) return { allowed: false, status: "verify_email" };
  return { allowed: true, status: "invited" };
}

async function assertBetaAccess(claims) {
  const result = evaluateBetaAccess(claims, await getBetaAccessConfig());
  if (result.allowed) return result;
  throw new HttpError(
    403,
    result.status === "verify_email"
      ? "Verifica tu correo electrónico para entrar en la beta de JJXCAPITAL."
      : "JJXCAPITAL está en beta privada y tu correo aún no tiene invitación."
  );
}

async function betaAccessEndpoint(req, res) {
  try {
    const claims = await requireFirebaseUser(req);
    const config = await getBetaAccessConfig();
    const result = evaluateBetaAccess(claims, config);
    return sendJson(res, 200, {
      allowed: result.allowed,
      status: result.status,
      owner: isBetaOwner(claims, config),
    });
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(res, error);
    console.error("Beta access check failed:", error?.message || "unknown_error");
    return sendJson(res, 503, { error: "No se pudo comprobar el acceso a la beta." });
  }
}

function resetBetaAccessCache() {
  cachedConfig = null;
  cachedAt = 0;
}

module.exports = {
  CONFIG_PATH,
  getBetaAccessConfig,
  evaluateBetaAccess,
  isBetaOwner,
  assertBetaAccess,
  betaAccessEndpoint,
  resetBetaAccessCache,
};
