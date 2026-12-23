import { describe, expect, it } from "vitest";
import { parseTimesheetHours } from "./timesheet";

describe("parseTimesheetHours", () => {
  it("accepts daily hours including fractional and zero hours", () => {
    expect(parseTimesheetHours("7.5")).toBe(7.5);
    expect(parseTimesheetHours("0")).toBe(0);
    expect(parseTimesheetHours("24")).toBe(24);
  });

  it("rejects missing, invalid, over-precision and excessive hours", () => {
    for (const value of ["", "-1", "24.01", "1.234", "NaN", "1e1"]) {
      expect(parseTimesheetHours(value)).toBeNull();
    }
  });
});
