const crypto = require("crypto");
const { inspectFirebaseSessionStatus } = require("./firebase-session");
const {
  isPreviewFirebaseEnvironment,
  getFirebaseProjectId,
  assertFirebaseProjectIsolation,
  getFirebaseServiceAccount,
} = require("./firebase-environment");

const IS_PREVIEW_DEPLOYMENT = isPreviewFirebaseEnvironment();
const PROJECT_ID = getFirebaseProjectId();
const PRICE_USD = 15;
const PRICE_USDT = 15;
const PAYMENT_DURATION_MS = 30 * 60 * 1000;
const SUBSCRIPTION_MONTH_MS = 30 * 24 * 60 * 60 * 1000;
// JJXCAPITAL's Production receiving wallet, used when BLOCKCHAIN_RECEIVER_ADDRESS
// is not set. Orders created for it stay verifiable after the variable changes.
const DEFAULT_RECEIVER_ADDRESS = "0x4c64b783f1babc0a2fe62f174873f415393c2269";
// Preview must never expose or reuse the live Production receiving wallet.
const RECEIVER_ADDRESS = String(
  IS_PREVIEW_DEPLOYMENT
    ? ""
    : process.env.BLOCKCHAIN_RECEIVER_ADDRESS || DEFAULT_RECEIVER_ADDRESS
).trim();
const BSC_RPC_URL = process.env.BSC_RPC_URL || "https://bsc-dataseed.bnbchain.org";
const BSC_USDT_CONTRACT = String(
  IS_PREVIEW_DEPLOYMENT
    ? ""
    : process.env.BSC_USDT_CONTRACT || "0x55d398326f99059fF775485246999027B3197955"
).trim().toLowerCase();
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const USDT_DECIMALS = 18;
const REQUIRED_BSC_CONFIRMATIONS = 12;

let cachedGoogleAccessToken = null;
let cachedGoogleAccessTokenExpiresAt = 0;
let cachedFirebaseKeys = null;
let cachedFirebaseKeysExpiresAt = 0;

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function sendJson(res, statusCode, payload) {
  res.status(statusCode).setHeader("Cache-Control", "no-store");
  return res.json(payload);
}

function sendMethodNotAllowed(res, allowed = "POST") {
  res.setHeader("Allow", allowed);
  return sendJson(res, 405, { error: "Método no permitido." });
}

function requirePost(req, res) {
  if (req.method !== "POST") {
    sendMethodNotAllowed(res);
    return false;
  }
  return true;
}

function getBearerToken(req) {
  const value = req.headers?.authorization || req.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(value));
  return match ? match[1].trim() : "";
}

function decodeBase64Url(value) {
  return Buffer.from(String(value).replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

async function getFirebaseSigningKeys() {
  if (cachedFirebaseKeys && Date.now() < cachedFirebaseKeysExpiresAt) return cachedFirebaseKeys;

  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new HttpError(503, "No se pudo verificar la sesión de Firebase. Inténtalo de nuevo.");
  const jwks = await response.json();
  cachedFirebaseKeys = new Map((jwks.keys || []).map((key) => [key.kid, key]));
  cachedFirebaseKeysExpiresAt = Date.now() + 60 * 60 * 1000;
  return cachedFirebaseKeys;
}

async function requireFirebaseUser(req, { allowDeletionPending = false } = {}) {
  try {
    assertFirebaseProjectIsolation();
  } catch (error) {
    const code = String(error?.message || "");
    if (code === "FIREBASE_PREVIEW_PROJECT_ID_MISSING") {
      throw new HttpError(503, "Firebase Preview está bloqueado hasta configurar un proyecto de pruebas independiente.");
    }
    if (code === "FIREBASE_PREVIEW_MUST_NOT_USE_PRODUCTION") {
      throw new HttpError(503, "Firebase Preview no puede utilizar el proyecto de Producción.");
    }
    throw new HttpError(503, "No se ha configurado un proyecto Firebase válido para este entorno.");
  }
  const token = getBearerToken(req);
  if (!token) throw new HttpError(401, "Inicia sesión para continuar.");
  const parts = token.split(".");
  if (parts.length !== 3) throw new HttpError(401, "La sesión no es válida. Vuelve a iniciar sesión.");

  let header;
  let claims;
  try {
    header = JSON.parse(decodeBase64Url(parts[0]).toString("utf8"));
    claims = JSON.parse(decodeBase64Url(parts[1]).toString("utf8"));
  } catch {
    throw new HttpError(401, "La sesión no es válida. Vuelve a iniciar sesión.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (header.alg !== "RS256" || !header.kid || claims.aud !== PROJECT_ID ||
      claims.iss !== "https://securetoken.google.com/" + PROJECT_ID ||
      !claims.sub || typeof claims.sub !== "string" ||
      !Number.isFinite(claims.exp) || claims.exp <= nowSeconds ||
      !Number.isFinite(claims.iat) || claims.iat > nowSeconds + 60 ||
      !Number.isFinite(claims.auth_time) || claims.auth_time > nowSeconds + 60) {
    throw new HttpError(401, "La sesión ha caducado o no pertenece a esta aplicación.");
  }

  const keys = await getFirebaseSigningKeys();
  let jwk = keys.get(header.kid);
  if (!jwk) {
    cachedFirebaseKeys = null;
    cachedFirebaseKeysExpiresAt = 0;
    const refreshedKeys = await getFirebaseSigningKeys();
    jwk = refreshedKeys.get(header.kid);
  }
  if (!jwk) throw new HttpError(401, "No se pudo validar la sesión.");

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  if (!crypto.verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]), publicKey, decodeBase64Url(parts[2]))) {
    throw new HttpError(401, "La sesión no es válida.");
  }

  let sessionStatus;
  try {
    sessionStatus = await inspectFirebaseSessionStatus({
      idToken: token,
      uid: claims.sub,
      authTime: claims.auth_time,
      env: process.env,
    });
  } catch (error) {
    console.error("Firebase session status check failed:", JSON.stringify({
      code: error?.code || "unavailable",
      diagnosticCode: error?.diagnosticCode || "NOT_PROVIDED",
    }));
    throw new HttpError(503, "No se pudo comprobar que la sesión de Firebase siga activa. Inténtalo de nuevo.");
  }
  if (!sessionStatus?.valid) {
    throw new HttpError(401, "La sesión de Firebase ha sido revocada o la cuenta está deshabilitada. Vuelve a iniciar sesión.");
  }

  if (!allowDeletionPending && process.env.FIRESTORE_ACCOUNT_DELETION_LOCKS_ACTIVE === "true") {
    const deletionLock = await getDocument("accountDeletionLocks/" + claims.sub);
    if (deletionLock) {
      throw new HttpError(403, "La eliminación de esta cuenta está en curso. No se pueden realizar más operaciones.");
    }
  }

  return claims;
}

function getServiceAccount() {
  let projectId;
  try {
    projectId = assertFirebaseProjectIsolation();
    return getFirebaseServiceAccount(process.env, projectId);
  } catch (error) {
    const code = String(error?.message || "");
    if (code === "FIREBASE_PREVIEW_PROJECT_ID_MISSING") {
      throw new HttpError(503, "Firebase Preview está bloqueado hasta configurar un proyecto de pruebas independiente.");
    }
    if (code === "FIREBASE_PREVIEW_MUST_NOT_USE_PRODUCTION") {
      throw new HttpError(503, "Firebase Preview no puede utilizar el proyecto de Producción.");
    }
    if (code === "FIREBASE_SERVICE_ACCOUNT_MISSING") {
      const message = IS_PREVIEW_DEPLOYMENT
        ? "Falta configurar la cuenta de servicio exclusiva de Firebase Preview."
        : "Los pagos todavía no están activados: falta configurar la cuenta de servicio de Firebase en Vercel.";
      throw new HttpError(503, message);
    }
    if (code === "FIREBASE_SERVICE_ACCOUNT_PROJECT_MISMATCH") {
      throw new HttpError(503, "La cuenta de servicio no pertenece al proyecto Firebase configurado para este entorno.");
    }
    throw new HttpError(503, "La configuración segura de Firebase no es válida.");
  }
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function getGoogleAccessToken() {
  if (cachedGoogleAccessToken && Date.now() < cachedGoogleAccessTokenExpiresAt - 60_000) {
    return cachedGoogleAccessToken;
  }

  const account = getServiceAccount();
  const now = Math.floor(Date.now() / 1000);
  const jwtHeader = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const jwtClaims = base64UrlEncode(JSON.stringify({
    iss: account.clientEmail,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsignedJwt = jwtHeader + "." + jwtClaims;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsignedJwt), account.privateKey);
  const assertion = unsignedJwt + "." + base64UrlEncode(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    console.error("Firebase service-account token exchange failed:", response.status, data.error || "unknown_error");
    throw new HttpError(503, "Firebase no está preparado para registrar pagos. Revisa las variables seguras de Vercel.");
  }

  cachedGoogleAccessToken = data.access_token;
  cachedGoogleAccessTokenExpiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  return cachedGoogleAccessToken;
}

function encodeDocumentPath(path) {
  return String(path).split("/").map(encodeURIComponent).join("/");
}

function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Invalid Firestore number");
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") {
    return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, toFirestoreValue(entry)])) } };
  }
  return { stringValue: String(value) };
}

function fromFirestoreValue(value = {}) {
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("mapValue" in value) return fromFirestoreFields(value.mapValue.fields || {});
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(fromFirestoreValue);
  if ("referenceValue" in value) return value.referenceValue;
  return null;
}

function fromFirestoreFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, fromFirestoreValue(value)]));
}

async function firestoreRequest(path, options = {}) {
  const token = await getGoogleAccessToken();
  const base = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents";
  const url = base + (path ? "/" + encodeDocumentPath(path) : "");
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 404) return { notFound: true, data: null };
    console.error("Firestore REST request failed:", response.status, data.error?.status || data.error?.message || "unknown_error");
    throw new HttpError(503, "No se pudo guardar o consultar el pago de forma segura.");
  }
  return { data };
}

async function getDocument(path) {
  const response = await firestoreRequest(path, { method: "GET" });
  if (response.notFound) return null;
  const document = response.data;
  return {
    name: document.name,
    updateTime: document.updateTime,
    createTime: document.createTime,
    data: fromFirestoreFields(document.fields || {}),
  };
}

// Counts with a Firestore COUNT aggregation. Firestore bills one read per
// batch of up to 1000 index entries instead of one read per listed document,
// which matters because plan checks and every P2P sync call this.
async function countDocuments(collectionPath, stopAt = Number.POSITIVE_INFINITY) {
  const segments = String(collectionPath).split("/").filter(Boolean);
  const collectionId = segments.pop();
  if (!collectionId || segments.length % 2 !== 0) {
    throw new Error("Invalid Firestore collection path.");
  }
  const token = await getGoogleAccessToken();
  const parent = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents" + (segments.length ? "/" + encodeDocumentPath(segments.join("/")) : "");
  const count = {};
  if (Number.isSafeInteger(stopAt) && stopAt > 0) count.upTo = String(stopAt);
  const response = await fetch(parent + ":runAggregationQuery", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId }] },
        aggregations: [{ alias: "total", count }],
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 404) return 0;
  if (!response.ok) {
    console.error("Firestore count request failed:", response.status, payload?.error?.status || payload?.[0]?.error?.status || "unknown_error");
    throw new HttpError(503, "No se pudo comprobar el uso del plan de forma segura.");
  }
  const rows = Array.isArray(payload) ? payload : [];
  const total = rows.find((row) => row?.result?.aggregateFields?.total)?.result.aggregateFields.total;
  const value = Number(total?.integerValue);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new HttpError(503, "No se pudo comprobar el uso del plan de forma segura.");
  }
  return value;
}

async function listDocumentsMatchingField(collectionPath, fieldName, fieldValue) {
  const segments = String(collectionPath).split("/").filter(Boolean);
  const collectionId = segments.pop();
  if (!collectionId || segments.length === 0 || !fieldName) {
    throw new Error("Invalid Firestore collection query.");
  }
  const token = await getGoogleAccessToken();
  const parentPath = segments.join("/");
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + encodeDocumentPath(parentPath) + ":runQuery";
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: { fieldFilter: { field: { fieldPath: fieldName }, op: "EQUAL", value: toFirestoreValue(fieldValue) } },
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Firestore filtered query failed:", response.status, payload.error?.status || payload.error?.message || "unknown_error");
    throw new HttpError(503, "No se pudo consultar el historial de movimientos del arbitraje.");
  }
  return (Array.isArray(payload) ? payload : []).filter((item) => item.document).map((item) => {
    const document = item.document;
    return {
      id: String(document.name || "").split("/").pop(),
      name: document.name,
      createTime: document.createTime,
      updateTime: document.updateTime,
      data: fromFirestoreFields(document.fields || {}),
    };
  });
}

async function hasDocumentsMatchingField(collectionPath, fieldName, fieldValue) {
  return (await listDocumentsMatchingField(collectionPath, fieldName, fieldValue)).length > 0;
}

async function listDocumentsMatchingAnyField(collectionPath, fieldName, fieldValues) {
  const values = Array.isArray(fieldValues) ? [...new Set(fieldValues.map(String))] : [];
  if (!values.length) return [];
  if (values.length > 30) throw new Error("Firestore IN queries accept at most 30 values.");
  const segments = String(collectionPath).split("/").filter(Boolean);
  const collectionId = segments.pop();
  if (!collectionId || segments.length === 0 || !fieldName) {
    throw new Error("Invalid Firestore collection query.");
  }
  const token = await getGoogleAccessToken();
  const parentPath = segments.join("/");
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + encodeDocumentPath(parentPath) + ":runQuery";
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: fieldName },
            op: "IN",
            value: { arrayValue: { values: values.map(toFirestoreValue) } },
          },
        },
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Firestore IN query failed:", response.status, payload.error?.status || "unknown_error");
    throw new HttpError(503, "No se pudo comprobar si algunas órdenes ya están registradas.");
  }
  return (Array.isArray(payload) ? payload : []).filter((item) => item.document).map((item) => {
    const document = item.document;
    return {
      id: String(document.name || "").split("/").pop(),
      name: document.name,
      createTime: document.createTime,
      updateTime: document.updateTime,
      data: fromFirestoreFields(document.fields || {}),
    };
  });
}

async function listAllDocuments(collectionPath, pageSize = 100, maxPages = 10) {
  const token = await getGoogleAccessToken();
  const base = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + encodeDocumentPath(collectionPath);
  const pageSizeValue = Math.max(1, Math.min(100, Number(pageSize) || 100));
  const maxPageCount = Math.max(1, Math.min(100, Number(maxPages) || 10));
  const documents = [];
  let pageToken = "";
  let page = 0;

  while (page < maxPageCount) {
    const params = new URLSearchParams({ pageSize: String(pageSizeValue) });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await fetch(base + "?" + params.toString(), {
      method: "GET",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 404) return documents.map((document) => ({
      id: String(document.name || "").split("/").pop(),
      name: document.name,
      updateTime: document.updateTime,
      createTime: document.createTime,
      data: fromFirestoreFields(document.fields || {}),
    }));
    if (!response.ok) {
      console.error("Firestore paginated list request failed:", response.status, payload.error?.status || payload.error?.message || "unknown_error");
      throw new HttpError(503, "No se pudieron consultar las sesiones de arbitraje de forma segura.");
    }
    documents.push(...(payload.documents || []));
    pageToken = String(payload.nextPageToken || "");
    page += 1;
    if (!pageToken) break;
  }

  if (pageToken) {
    throw new HttpError(503, "Hay demasiadas sesiones para completar la vinculación automática. Cierra o elimina sesiones antiguas e inténtalo de nuevo.");
  }
  return documents.map((document) => ({
    id: String(document.name || "").split("/").pop(),
    name: document.name,
    updateTime: document.updateTime,
    createTime: document.createTime,
    data: fromFirestoreFields(document.fields || {}),
  }));
}

async function listCollectionIds(documentPath, pageSize = 100, maxPages = 100) {
  const token = await getGoogleAccessToken();
  const base = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + encodeDocumentPath(documentPath) + ":listCollectionIds";
  const safePageSize = Math.max(1, Math.min(100, Number(pageSize) || 100));
  const safeMaxPages = Math.max(1, Math.min(100, Number(maxPages) || 100));
  const collectionIds = [];
  let pageToken = "";
  let page = 0;

  while (page < safeMaxPages) {
    const response = await fetch(base, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        pageSize: safePageSize,
        ...(pageToken ? { pageToken } : {}),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 404) return collectionIds;
    if (!response.ok) {
      console.error("Firestore collection IDs request failed:", response.status, payload.error?.status || payload.error?.message || "unknown_error");
      throw new HttpError(503, "No se pudieron enumerar los datos de la cuenta para eliminarlos de forma segura.");
    }
    collectionIds.push(...(Array.isArray(payload.collectionIds) ? payload.collectionIds : []));
    pageToken = String(payload.nextPageToken || "");
    page += 1;
    if (!pageToken) return [...new Set(collectionIds)];
  }

  if (pageToken) {
    throw new HttpError(503, "La cuenta contiene demasiadas colecciones para completar una eliminación segura en una sola solicitud.");
  }
  return [...new Set(collectionIds)];
}

async function listRootDocumentsMatchingField(collectionId, fieldName, fieldValue) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(String(collectionId || "")) ||
      !/^[A-Za-z0-9_.]{1,128}$/.test(String(fieldName || ""))) {
    throw new Error("Invalid root Firestore query.");
  }

  const token = await getGoogleAccessToken();
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents:runQuery";
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: fieldName },
            op: "EQUAL",
            value: toFirestoreValue(fieldValue),
          },
        },
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 404) return [];
  if (!response.ok) {
    console.error("Firestore root collection query failed:", response.status, payload.error?.status || payload.error?.message || "unknown_error");
    throw new HttpError(503, "No se pudieron localizar todos los índices de pago vinculados a la cuenta.");
  }

  return (Array.isArray(payload) ? payload : [])
    .filter((item) => item.document)
    .map((item) => {
      const document = item.document;
      return {
        id: String(document.name || "").split("/").pop(),
        name: document.name,
        updateTime: document.updateTime,
        createTime: document.createTime,
        data: fromFirestoreFields(document.fields || {}),
      };
    });
}

function buildConnectedBinanceP2PQuery({ startAfter = null, limit = 25 } = {}) {
  // Scan the collection group by document name only. Filtering connectionStatus
  // inside Firestore required a collection-group field index that was not present
  // in this project and caused HTTP 400. The scheduler already filters eligible
  // Binance integrations after this bounded page is returned.
  const structuredQuery = {
    from: [{ collectionId: "privateIntegrations", allDescendants: true }],
    orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
    limit: Math.max(1, Math.min(100, Number(limit) || 25)),
  };
  if (startAfter) {
    structuredQuery.startAt = {
      values: [{ referenceValue: String(startAfter) }],
      before: false,
    };
  }
  return structuredQuery;
}

async function listConnectedBinanceP2PIntegrations({ startAfter = null, limit = 25 } = {}) {
  const token = await getGoogleAccessToken();
  const base = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents:runQuery";
  const response = await fetch(base, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: buildConnectedBinanceP2PQuery({ startAfter, limit }),
    }),
  });
  const rawBody = await response.text();
  let payload = {};
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const apiError = payload?.error && typeof payload.error === "object" ? payload.error : {};
    const detailMessages = Array.isArray(apiError.details)
      ? apiError.details.slice(0, 5).map((detail) => ({
        reason: detail?.reason || null,
        message: typeof detail?.message === "string" ? detail.message.slice(0, 500) : null,
      }))
      : [];
    console.error("Firestore Binance P2P scheduler query failed:", JSON.stringify({
      httpStatus: response.status,
      httpStatusText: response.statusText || null,
      firestoreStatus: apiError.status || null,
      firestoreCode: apiError.code || null,
      message: (apiError.message || payload?.message || "").toString().slice(0, 1000) || null,
      details: detailMessages,
      contentType: response.headers?.get?.("content-type") || null,
      responsePreview: !apiError.message && rawBody ? rawBody.slice(0, 500) : null,
    }));
    throw new HttpError(503, "No se pudieron consultar las conexiones Binance P2P.");
  }

  return (Array.isArray(payload) ? payload : [])
    .filter((item) => item.document)
    .map((item) => {
      const document = item.document;
      const name = String(document.name || "");
      const marker = "/documents/users/";
      const markerIndex = name.indexOf(marker);
      const segments = markerIndex >= 0
        ? name.slice(markerIndex + marker.length).split("/")
        : [];
      const uid = segments.length === 3 &&
        segments[1] === "privateIntegrations" &&
        segments[2] === "binanceP2P"
        ? decodeURIComponent(segments[0])
        : null;
      return {
        name,
        updateTime: document.updateTime,
        uid,
        data: fromFirestoreFields(document.fields || {}),
      };
    });
}


async function listConnectedBybitP2PIntegrations({ startAfter = null, limit = 25 } = {}) {
  const token = await getGoogleAccessToken();
  const base = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents:runQuery";
  const response = await fetch(base, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: buildConnectedBinanceP2PQuery({ startAfter, limit }),
    }),
  });
  const rawBody = await response.text();
  let payload = {};
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const apiError = payload?.error && typeof payload.error === "object" ? payload.error : {};
    const detailMessages = Array.isArray(apiError.details)
      ? apiError.details.slice(0, 5).map((detail) => ({
        reason: detail?.reason || null,
        message: typeof detail?.message === "string" ? detail.message.slice(0, 500) : null,
      }))
      : [];
    console.error("Firestore Bybit P2P scheduler query failed:", JSON.stringify({
      httpStatus: response.status,
      httpStatusText: response.statusText || null,
      firestoreStatus: apiError.status || null,
      firestoreCode: apiError.code || null,
      message: (apiError.message || payload?.message || "").toString().slice(0, 1000) || null,
      details: detailMessages,
      contentType: response.headers?.get?.("content-type") || null,
      responsePreview: !apiError.message && rawBody ? rawBody.slice(0, 500) : null,
    }));
    throw new HttpError(503, "No se pudieron consultar las conexiones Bybit P2P.");
  }

  return (Array.isArray(payload) ? payload : [])
    .filter((item) => item.document)
    .map((item) => {
      const document = item.document;
      const name = String(document.name || "");
      const marker = "/documents/users/";
      const markerIndex = name.indexOf(marker);
      const segments = markerIndex >= 0
        ? name.slice(markerIndex + marker.length).split("/")
        : [];
      const uid = segments.length === 3 &&
        segments[1] === "privateIntegrations" &&
        segments[2] === "bybitP2P"
        ? decodeURIComponent(segments[0])
        : null;
      return {
        name,
        updateTime: document.updateTime,
        uid,
        data: fromFirestoreFields(document.fields || {}),
      };
    });
}

async function listDocuments(collectionPath, pageSize = 50) {
  const token = await getGoogleAccessToken();
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + encodeDocumentPath(collectionPath) +
    "?pageSize=" + Math.max(1, Math.min(100, Number(pageSize) || 50));
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 404) return [];
  if (!response.ok) {
    console.error("Firestore list request failed:", response.status, payload.error?.status || payload.error?.message || "unknown_error");
    throw new HttpError(503, "No se pudo consultar el historial de pagos de forma segura.");
  }
  return (payload.documents || []).map((document) => ({
    id: String(document.name || "").split("/").pop(),
    name: document.name,
    updateTime: document.updateTime,
    createTime: document.createTime,
    data: fromFirestoreFields(document.fields || {}),
  }));
}

// Newest documents first. A plain list is ordered by document ID, which for
// random IDs means an arbitrary subset once a collection outgrows one page.
async function listRecentDocuments(collectionPath, orderField, limit = 50) {
  const segments = String(collectionPath).split("/").filter(Boolean);
  const collectionId = segments.pop();
  if (!collectionId || segments.length === 0 || segments.length % 2 !== 0 ||
      !/^[A-Za-z0-9_]{1,128}$/.test(String(orderField || ""))) {
    throw new Error("Invalid Firestore ordered query.");
  }
  const token = await getGoogleAccessToken();
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) +
    "/databases/(default)/documents/" + encodeDocumentPath(segments.join("/")) + ":runQuery";
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        orderBy: [{ field: { fieldPath: orderField }, direction: "DESCENDING" }],
        limit: Math.max(1, Math.min(100, Number(limit) || 50)),
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 404) return [];
  if (!response.ok) {
    console.error("Firestore ordered query failed:", response.status, payload?.error?.status || payload?.[0]?.error?.status || "unknown_error");
    throw new HttpError(503, "No se pudo consultar el historial de pagos de forma segura.");
  }
  return (Array.isArray(payload) ? payload : []).filter((item) => item.document).map((item) => {
    const document = item.document;
    return {
      id: String(document.name || "").split("/").pop(),
      name: document.name,
      updateTime: document.updateTime,
      createTime: document.createTime,
      data: fromFirestoreFields(document.fields || {}),
    };
  });
}

async function createDocument(path, data) {
  const response = await firestoreRequest(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestoreValue(value)])),
    }),
  });
  return response.data;
}

function documentName(path) {
  return "projects/" + PROJECT_ID + "/databases/(default)/documents/" + path.split("/").map(encodeURIComponent).join("/");
}

async function commitWrites(writes) {
  const token = await getGoogleAccessToken();
  const url = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(PROJECT_ID) + "/databases/(default)/documents:commit";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ writes }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 409 || response.status === 400) {
      throw new HttpError(409, "El registro se ha modificado o ya existe. Actualiza la pantalla e inténtalo de nuevo.");
    }
    console.error("Firestore commit failed:", response.status, data.error?.status || data.error?.message || "unknown_error");
    throw new HttpError(503, "No se pudo confirmar el pago en la base de datos.");
  }
  return data;
}

function toFields(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestoreValue(value)]));
}

function createWrite(path, data, precondition) {
  const write = {
    update: { name: documentName(path), fields: toFields(data) },
    updateMask: { fieldPaths: Object.keys(data) },
  };
  if (precondition) write.currentDocument = precondition;
  return write;
}

async function activateProWithPayment({ uid, paymentPath, paymentDocument, paymentUpdate, transactionPath, transactionData }) {
  const userPath = "users/" + uid;
  const userDocument = await getDocument(userPath);
  if (!userDocument) throw new HttpError(409, "No se encontró el perfil de usuario para activar el plan.");

  const currentExpiry = userDocument.data.subscriptionExpiresAt ? new Date(userDocument.data.subscriptionExpiresAt) : null;
  const baseDate = currentExpiry && Number.isFinite(currentExpiry.getTime()) && currentExpiry > new Date()
    ? currentExpiry
    : new Date();
  const nextExpiry = new Date(baseDate.getTime() + SUBSCRIPTION_MONTH_MS);
  const now = new Date();

  const writes = [];
  if (transactionPath && transactionData) {
    writes.push({
      update: { name: documentName(transactionPath), fields: toFields(transactionData) },
      currentDocument: { exists: false },
    });
  }
  writes.push(createWrite(paymentPath, paymentUpdate, paymentDocument?.updateTime
    ? { updateTime: paymentDocument.updateTime }
    : { exists: false }));
  writes.push(createWrite(userPath, {
    plan: "pro",
    subscriptionStatus: "active",
    subscriptionProvider: paymentUpdate.provider,
    subscriptionStartedAt: now,
    subscriptionExpiresAt: nextExpiry,
    subscriptionPaymentId: paymentUpdate.paymentId,
    subscriptionUpdatedAt: now,
  }, userDocument.updateTime ? { updateTime: userDocument.updateTime } : undefined));

  await commitWrites(writes);
  return { expiresAt: nextExpiry.toISOString() };
}

function assertPaymentConfiguration() {
  if (IS_PREVIEW_DEPLOYMENT) {
    throw new HttpError(503, "Los pagos están deshabilitados en Preview. No envíes fondos desde este entorno de pruebas.");
  }
  if (!/^[0-9a-f]{40}$/i.test(RECEIVER_ADDRESS.replace(/^0x/i, ""))) {
    throw new HttpError(503, "La dirección de recepción BEP20 no está configurada correctamente.");
  }
  if (!/^0x[0-9a-f]{40}$/.test(BSC_USDT_CONTRACT)) {
    throw new HttpError(503, "El contrato del token BEP20 no está configurado correctamente.");
  }
}

function getPaymentConstants() {
  return {
    priceUsd: PRICE_USD,
    amount: PRICE_USDT,
    currency: "USDT",
    providerAddress: RECEIVER_ADDRESS,
    network: "BNB Smart Chain (BEP20)",
    chainId: 56,
    tokenContract: BSC_USDT_CONTRACT,
    tokenDecimals: USDT_DECIMALS,
    requiredConfirmations: REQUIRED_BSC_CONFIRMATIONS,
  };
}

async function rpc(method, params) {
  const response = await fetch(BSC_RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: crypto.randomInt(1, 2 ** 30), method, params }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.error) {
    throw new HttpError(503, "No se pudo consultar la BNB Smart Chain. Inténtalo de nuevo más tarde.");
  }
  return payload.result;
}

function errorResponse(res, error) {
  if (error instanceof HttpError) return sendJson(res, error.statusCode, { error: error.message });
  console.error("Payment API error:", error?.message || "unknown_error");
  return sendJson(res, 500, { error: "Ocurrió un error al procesar el pago. No se ha activado el plan." });
}

module.exports = {
  HttpError,
  PRICE_USD,
  PRICE_USDT,
  PAYMENT_DURATION_MS,
  RECEIVER_ADDRESS,
  DEFAULT_RECEIVER_ADDRESS,
  BSC_RPC_URL,
  BSC_USDT_CONTRACT,
  TRANSFER_TOPIC,
  USDT_DECIMALS,
  REQUIRED_BSC_CONFIRMATIONS,
  sendJson,
  requirePost,
  requireFirebaseUser,
  getDocument,
  listDocuments,
  listRecentDocuments,
  listAllDocuments,
  listCollectionIds,
  listRootDocumentsMatchingField,
  listConnectedBinanceP2PIntegrations,
  listConnectedBybitP2PIntegrations,
  buildConnectedBinanceP2PQuery,
  countDocuments,
  listDocumentsMatchingField,
  listDocumentsMatchingAnyField,
  hasDocumentsMatchingField,
  createDocument,
  commitWrites,
  documentName,
  createWrite,
  toFields,
  activateProWithPayment,
  assertPaymentConfiguration,
  getPaymentConstants,
  rpc,
  errorResponse,
};
