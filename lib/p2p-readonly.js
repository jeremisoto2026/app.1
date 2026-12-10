const { HttpError, commitWrites, documentName } = require("./payments");

// Connections saved before read-only keys were enforced are checked once, on
// their next sync. A key that can trade, transfer or withdraw is deleted with
// its connection instead of being kept, and the user is asked to reconnect.
async function enforceReadOnlyConnection({
  state,
  integration,
  integrationPath,
  credentials,
  assertReadOnlyPermissions,
  providerLabel,
}) {
  if (state?.readOnlyVerifiedAt) return {};
  try {
    await assertReadOnlyPermissions(credentials);
  } catch (error) {
    if (error instanceof HttpError && error.statusCode === 400) {
      await commitWrites([{
        delete: documentName(integrationPath),
        currentDocument: integration?.updateTime
          ? { updateTime: integration.updateTime }
          : { exists: true },
      }]);
      throw new HttpError(
        409,
        "Hemos desconectado " + providerLabel + " porque la API key guardada permite operar, transferir o retirar fondos. Vuelve a conectarlo con una key de solo lectura."
      );
    }
    throw error;
  }
  return { readOnlyVerifiedAt: new Date() };
}

module.exports = { enforceReadOnlyConnection };
