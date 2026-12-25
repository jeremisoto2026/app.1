import { assertSessionStart, parseEditedDate, parseOperationDate, toLocalInputValue } from "./operationDate";

const now = new Date(2026, 11, 25, 10, 30, 20);

test("shows local time and treats the current minute or an empty field as now", () => {
  expect(toLocalInputValue(now)).toBe("2026-12-25T10:30");
  expect(parseOperationDate("", now)).toBeNull();
  expect(parseOperationDate("2026-12-25T10:30", now)).toBeNull();
});

test("keeps a past date and rejects future or invalid ones", () => {
  expect(parseOperationDate("2026-12-21T09:15", now)).toEqual(new Date(2026, 11, 21, 9, 15));
  expect(() => parseOperationDate("2026-12-25T10:31", now)).toThrow("futura");
  expect(() => parseOperationDate("0026-12-25T10:31", now)).toThrow("válidas");
});

test("an untouched date is not saved again and a new one is checked", () => {
  const original = new Date(2026, 11, 20, 8, 5, 42);
  expect(parseEditedDate("2026-12-20T08:05", original, now)).toBeNull();
  expect(parseEditedDate("2026-12-19T08:05", original, now)).toEqual(new Date(2026, 11, 19, 8, 5));
  expect(parseEditedDate("2026-12-25T10:30", original, now)).toEqual(now);
  expect(() => parseEditedDate("", original, now)).toThrow("válidas");
  expect(() => parseEditedDate("2026-12-26T10:30", original, now)).toThrow("futura");
  // Old operations without a date can stay that way or receive one.
  expect(parseEditedDate("", null, now)).toBeNull();
});

test("a new date cannot make an arbitrage start with the wrong operation", () => {
  const buy = { id: "a", operation_type: "Compra", date: new Date(2026, 11, 10) };
  const sell = { id: "b", operation_type: "Venta", date: new Date(2026, 11, 12) };
  expect(() => assertSessionStart({ initialCapitalType: "fiat" }, [sell, buy])).not.toThrow();
  expect(() => assertSessionStart({ initialCapitalType: "fiat" }, [buy, { ...sell, date: new Date(2026, 11, 9) }])).toThrow("empezar por una compra");
  expect(() => assertSessionStart({ initialCapitalType: "crypto" }, [buy, sell])).toThrow("empezar por una venta");
});
