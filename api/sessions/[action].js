const { sendJson } = require("../../lib/payments");
const sessionActions = require("../../lib/sessions");

module.exports = function sessionsEndpoint(req, res) {
  const action = String(req.query?.action || "");
  if (action === "beta-access") {
    return require("../../lib/beta-access").betaAccessEndpoint(req, res);
  }
  const betaActions = { feedback: "sendFeedback", "report-error": "reportError", "beta-inbox": "inbox" };
  if (Object.hasOwn(betaActions, action)) {
    return require("../../lib/beta-feedback")[betaActions[action]](req, res);
  }
  if (action === "delete-account") {
    return require("../../lib/account-delete-endpoint")(req, res);
  }
  // Own names only: "toString" or "constructor" would run an inherited
  // function that never answers and keeps the request open until it times out.
  const handler = Object.hasOwn(sessionActions, action) ? sessionActions[action] : null;
  if (!handler) return sendJson(res, 404, { error: "La acción de sesión no existe." });
  return handler(req, res);
};
