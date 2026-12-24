import { expect, it } from "vitest";
import { movePeriod, nextPeriodToRun } from "./period";

it("moves across the end of a year", () => {
  expect(movePeriod("2026-12", 1)).toBe("2027-01");
  expect(movePeriod("2027-01", -1)).toBe("2026-12");
});

it("starts with this month when nothing is finished", () => {
  expect(nextPeriodToRun([], "2026-12")).toBe("2026-12");
});

it("follows the last finished month", () => {
  expect(nextPeriodToRun(["2026-10", "2026-09"], "2026-12")).toBe("2026-11");
  expect(nextPeriodToRun(["2026-12"], "2026-12")).toBe("2027-01");
});

it("ignores a finished month in the future, but never offers it again", () => {
  expect(nextPeriodToRun(["2027-01"], "2026-12")).toBe("2026-12");
  expect(nextPeriodToRun(["2026-12", "2027-01"], "2026-12")).toBe("2027-02");
});
