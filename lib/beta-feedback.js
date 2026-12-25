// Opinions and browser errors from the beta. Both reach the owner's inbox in
// Profile. They share the sessions function because the Vercel Hobby plan
// allows 12 functions and the project already uses them.
const crypto = require("crypto");
const {
  HttpError,
  sendJson,
  requirePost,
  requireFirebaseUser,
  getDocument,
  listDocuments,
  commitWrites,
  createWrite,
  errorResponse,
} = require("./payments");
const { assertBetaAccess, getBetaAccessConfig, isBetaOwner } = require("./beta-access");

const CATEGORIES = ["error", "idea", "opinion"];
const MAX_MESSAGE = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LIMITS = {
  feedback: { perDay: 20, waitMs: 10 * 1000 },
  errors: { perDay: 30, waitMs: 0 },
};
const INBOX_SIZE = 50;

const clean = (value, max) => String(value ?? "")
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max);

// Error texts can quote whatever the app was handling. Remove what could
// identify a person or work as a key before storing them.
function redact(value, max) {
  return clean(String(value ?? "").slice(0, 8000)
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[correo]")
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s):]*/gi, "$1")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[oculto]"), max);
}

// The guard lives in the user's own tree, so deleting the account deletes it.
async function reserveSlot(uid, kind, now) {
  const path = "users/" + uid + "/betaGuards/" + kind;
  const guard = await getDocument(path);
  const { perDay, waitMs } = LIMITS[kind];
  const startedAt = new Date(guard?.data?.startedAt || 0).getTime() || 0;
  const lastAt = new Date(guard?.data?.lastAt || 0).getTime() || 0;
  const sameDay = now - startedAt < DAY_MS;
  const count = sameDay ? Number(guard?.data?.count) || 0 : 0;
  if (now - lastAt < waitMs) throw new HttpError(429, "Espera unos segundos antes de enviar otro mensaje.");
  if (count >= perDay) throw new HttpError(429, "Has llegado al máximo de mensajes de hoy. Escríbenos a soportejjxcapital@gmail.com.");
  return createWrite(path, {
    startedAt: new Date(sameDay ? startedAt : now),
    lastAt: new Date(now),
    count: count + 1,
  }, guard?.updateTime ? { updateTime: guard.updateTime } : { exists: false });
}

// Firestore lists by ID, so an ID that shrinks with time lists newest first.
const newestFirstId = (now) =>
  String(9999999999999 - now).padStart(13, "0") + "-" + crypto.randomBytes(6).toString("hex");

async function sendFeedback(req, res) {
  if (!requirePost(req, res)) return;
  try {
    const claims = await requireFirebaseUser(req);
    await assertBetaAccess(claims);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const message = clean(body.message, MAX_MESSAGE);
    if (message.length < 3) throw new HttpError(400, "Escribe tu opinión antes de enviarla.");
    const now = Date.now();
    await commitWrites([
      await reserveSlot(claims.sub, "feedback", now),
      createWrite("feedback/" + newestFirstId(now), {
        uid: claims.sub,
        email: clean(claims.email, 200),
        category: CATEGORIES.includes(body.category) ? body.category : "opinion",
        message,
        section: clean(body.section, 40),
        device: clean(req.headers?.["user-agent"], 200),
        createdAt: new Date(now),
      }, { exists: false }),
    ]);
    return sendJson(res, 200, { success: true });
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(res, error);
    console.error("Beta feedback failed:", error?.message || "unknown_error");
    return sendJson(res, 500, { error: "No se pudo enviar tu opinión. Inténtalo de nuevo." });
  }
}

async function reportError(req, res) {
  if (!requirePost(req, res)) return;
  try {
    const claims = await requireFirebaseUser(req);
    await assertBetaAccess(claims);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const message = redact(body.message, 300);
    if (!message) throw new HttpError(400, "Falta el error.");
    const section = clean(body.section, 40);
    const now = Date.now();
    // The same error from any number of people is one entry with a counter.
    const path = "clientErrors/" + crypto.createHash("sha256").update(section + "|" + message).digest("hex").slice(0, 32);
    const known = await getDocument(path);
    await commitWrites([
      await reserveSlot(claims.sub, "errors", now),
      createWrite(path, {
        message,
        section,
        detail: redact(body.detail, 1500),
        device: clean(req.headers?.["user-agent"], 200),
        count: (Number(known?.data?.count) || 0) + 1,
        firstSeenAt: known?.data?.firstSeenAt ? new Date(known.data.firstSeenAt) : new Date(now),
        lastSeenAt: new Date(now),
      }, known?.updateTime ? { updateTime: known.updateTime } : { exists: false }),
    ]);
    console.error("Browser error reported:", JSON.stringify({ section, message }));
    return sendJson(res, 200, { success: true });
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(res, error);
    console.error("Browser error report failed:", error?.message || "unknown_error");
    return sendJson(res, 500, { error: "No se pudo registrar el error." });
  }
}

async function inbox(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Método no permitido." });
  }
  try {
    const claims = await requireFirebaseUser(req);
    if (!isBetaOwner(claims, await getBetaAccessConfig())) {
      throw new HttpError(403, "Solo el responsable de JJXCAPITAL puede ver este buzón.");
    }
    const [feedback, errors] = await Promise.all([
      listDocuments("feedback", INBOX_SIZE),
      listDocuments("clientErrors", INBOX_SIZE),
    ]);
    const time = (value) => new Date(value || 0).getTime() || 0;
    return sendJson(res, 200, {
      feedback: feedback.map(({ id, data }) => ({
        id, email: data.email || "", category: data.category || "opinion", message: data.message || "",
        section: data.section || "", createdAt: data.createdAt || null,
      })),
      errors: errors.map(({ id, data }) => ({
        id, message: data.message || "", section: data.section || "", device: data.device || "",
        count: Number(data.count) || 1, lastSeenAt: data.lastSeenAt || null,
      })).sort((a, b) => time(b.lastSeenAt) - time(a.lastSeenAt)),
    });
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(res, error);
    console.error("Beta inbox failed:", error?.message || "unknown_error");
    return sendJson(res, 500, { error: "No se pudo abrir el buzón." });
  }
}

module.exports = { sendFeedback, reportError, inbox, redact };
