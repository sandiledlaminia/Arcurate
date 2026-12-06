import { describe, expect, it } from "vitest";
import { monthGrid, shiftMonth, submittedDays } from "./timesheet-calendar";

describe("timesheet calendar", () => {
  it("builds Monday-first whole weeks", () => {
    const grid = monthGrid("2026-02");
    expect(grid).toHaveLength(35);
    expect(grid[0]).toEqual({ day: "2026-01-26", inMonth: false });
    expect(grid[6]).toEqual({ day: "2026-02-01", inMonth: true });
    const may = monthGrid("2026-05");
    expect(may[0]).toEqual({ day: "2026-04-27", inMonth: false });
    expect(may.length % 7).toBe(0);
    expect(may.filter((cell) => cell.inMonth)).toHaveLength(31);
  });

  it("shifts months across years", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });

  it("collects submitted days", () => {
    expect([...submittedDays([{ day: "2026-05-01" }, { day: "bad" }])]).toEqual(["2026-05-01"]);
  });
});
