import React from "react";

// Steps follow the exchanges' own help pages. The server refuses any key that
// can trade or withdraw, so the guide only describes read-only keys.
const GUIDES = {
  binance: {
    name: "Binance",
    help: "https://www.binance.com/es/support/faq/detail/360002502072",
    before: "Necesitas la identidad verificada, la verificación en dos pasos y algún depósito hecho en tu cuenta Spot.",
    steps: [
      "Entra en Binance desde el navegador. Abre el menú de tu cuenta y elige «Gestión de API».",
      "Pulsa «Crear API» y elige «Generada por el sistema». Ponle un nombre, por ejemplo JJXCAPITAL, y completa la verificación.",
      "Deja activado solo «Habilitar lectura». No actives trading, transferencias ni retiros.",
      "Deja el acceso por IP sin restricciones. Con ese ajuste Binance solo permite leer.",
      "Copia la API Key y la Secret Key, pégalas aquí y pulsa conectar. Binance solo muestra la Secret Key una vez.",
    ],
    after: "Si Binance rechaza la clave, comprueba que copiaste las dos completas y que no la has borrado.",
  },
  bybit: {
    name: "Bybit",
    help: "https://learn.bybit.com/en/bybit-guide/how-to-create-a-bybit-api-key",
    before: "Bybit solo da acceso al historial P2P por API a anunciantes generales o superiores. Si no lo eres, registra tus operaciones a mano.",
    steps: [
      "Entra en Bybit desde el navegador. Pulsa el icono de tu cuenta y elige «API».",
      "Pulsa «Crear nueva clave» y elige «Claves de API generadas por el sistema». Ponle un nombre, por ejemplo JJXCAPITAL.",
      "Elige «Solo lectura» y marca el permiso P2P. No marques nada más.",
      "Elige la opción sin restricción de IP y completa la verificación.",
      "Copia la API Key y la API Secret, pégalas aquí y pulsa conectar. Guárdalas antes de cerrar esa ventana.",
    ],
    after: "Sin restricción de IP, la clave de Bybit caduca a los 90 días, o a los 7 días si cambias la contraseña. Cuando pase, crea otra y vuelve a conectarla.",
  },
};

export default function ExchangeKeyGuide({ exchange }) {
  const guide = GUIDES[exchange];
  return (
    <details className="jjx-more key-guide">
      <summary>Cómo crear la clave de {guide.name}, paso a paso</summary>
      <p><strong>Antes de empezar.</strong> {guide.before}</p>
      <ol>{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <p>{guide.after}</p>
      <p>
        Los nombres de los botones pueden variar un poco. No envíes tus claves a nadie: JJXCAPITAL nunca te las pedirá por mensaje.{" "}
        <a href={guide.help} target="_blank" rel="noopener noreferrer">Ver la ayuda oficial de {guide.name}</a>
      </p>
    </details>
  );
}
