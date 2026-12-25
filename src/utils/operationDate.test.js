import { parseOperationDate, toLocalInputValue } from "./operationDate";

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
