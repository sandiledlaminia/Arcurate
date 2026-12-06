import { describe, expect, it } from "vitest";
import { clockedHours, isMorning } from "./clock";

describe("isMorning", () => {
  it("is true before noon in Johannesburg only", () => {
    expect(isMorning(new Date("2026-01-01T09:59:00Z"))).toBe(true);
    expect(isMorning(new Date("2026-01-01T10:00:00Z"))).toBe(false);
    expect(isMorning(new Date("2026-01-01T22:00:00Z"))).toBe(true);
  });
});

describe("clockedHours", () => {
  it("rounds to two decimals, never goes negative and caps at 24", () => {
    expect(clockedHours(0, 8.5 * 3_600_000)).toBe(8.5);
    expect(clockedHours(0, 7_999_999)).toBe(2.22);
    expect(clockedHours(5000, 0)).toBe(0);
    expect(clockedHours(0, 30 * 3_600_000)).toBe(24);
  });
});
