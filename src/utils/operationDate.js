// Value for a datetime-local input, in the user's own time zone.
export const toLocalInputValue = (date = new Date()) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

// Date to send for a manual operation. null means "now": the server stamps it to the
// second, which keeps the order of operations written down one after another.
export const parseOperationDate = (value, now = new Date()) => {
  if (!value || value === toLocalInputValue(now)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getFullYear() < 2009) throw new Error("Introduce una fecha y hora válidas.");
  if (date > now) throw new Error("La fecha de la operación no puede ser futura.");
  return date;
};
