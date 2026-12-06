import { describe, expect, it } from "vitest";
import { isTimesheetUnread, parseTimesheetNotification, unreadTimesheetCount } from "./timesheet-notifications";

const stamp = (ms: number) => ({ toMillis: () => ms });

describe("timesheet notifications", () => {
  const sheet = parseTimesheetNotification("e1__2026-05-04", {
    employeeId: "e1", day: "2026-05-04", hours: 8, updatedAt: stamp(2000),
  });

  it("is unread without a receipt and read after one", () => {
    expect(isTimesheetUnread(sheet, new Map())).toBe(true);
    expect(isTimesheetUnread(sheet, new Map([[sheet.id, 3000]]))).toBe(false);
  });

  it("becomes unread again when edited after being read", () => {
    expect(isTimesheetUnread(sheet, new Map([[sheet.id, 1000]]))).toBe(true);
    expect(unreadTimesheetCount([sheet], new Map([[sheet.id, 1000]]))).toBe(1);
  });

  it("rejects malformed data", () => {
    expect(() => parseTimesheetNotification("x", { employeeId: "e1" })).toThrow();
  });
});
