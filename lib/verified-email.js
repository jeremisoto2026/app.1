const { HttpError } = require("./payments");

// Anyone can register with an address they do not own. Exchange credentials are
// only accepted once the account has proved it controls its email.
function requireVerifiedEmail(claims) {
  if (claims?.email_verified === true) return;
  throw new HttpError(
    403,
    "Verifica tu correo electrónico antes de conectar un exchange. Abre el enlace que te enviamos o pide uno nuevo desde el aviso de la aplicación."
  );
}

module.exports = { requireVerifiedEmail };
