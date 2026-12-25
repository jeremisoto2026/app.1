// Value for a datetime-local input, in the user's own time zone.
export const toLocalInputValue = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

// Date chosen in the edit form, or null when it was not changed. The field has no
// seconds, so saving it untouched would move the operation within its minute.
export const parseEditedDate = (value, original, now = new Date()) => {
  if (!value) {
    if (!original) return null;
    throw new Error("Introduce una fecha y hora válidas.");
  }
  if (original && value === toLocalInputValue(original)) return null;
  return parseOperationDate(value, now) || now;
};

// An arbitrage starts by buying, or by selling when it started with crypto.
// Moving a date must not leave the opposite operation in first place.
export const assertSessionStart = (session, operations) => {
  if (!session || !operations.length) return;
  const time = ({ date }) => date?.getTime() ?? 0;
  const first = [...operations].sort((a, b) => time(a) - time(b) || String(a.id).localeCompare(String(b.id)))[0];
  const required = session.initialCapitalType === "crypto" ? "Venta" : "Compra";
  if (first.operation_type !== required) {
    throw new Error("Con esa fecha, el arbitraje empezaría por una " + first.operation_type.toLowerCase() +
      " y debe empezar por una " + required.toLowerCase() + ". Revisa la fecha.");
  }
};

// Date to send for a manual operation. null means "now": the server stamps it to the
// second, which keeps the order of operations written down one after another.
export const parseOperationDate = (value, now = new Date()) => {
  if (!value || value === toLocalInputValue(now)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getFullYear() < 2009) throw new Error("Introduce una fecha y hora válidas.");
  if (date > now) throw new Error("La fecha de la operación no puede ser futura.");
  return date;
};
