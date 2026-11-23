import { describe, expect, it } from "vitest";
import { attendanceDay, nextAttendanceAction } from "./attendance";

describe("attendance", () => {
  it("uses the Johannesburg calendar day", () => {
    expect(attendanceDay(new Date("2026-01-01T22:30:00Z"))).toBe("2026-01-02");
  });

  it("checks in, ignores rapid taps, and checks out once", () => {
    const state = { checkInMillis: 100_000, checkInRequestId: "first" };
    expect(nextAttendanceAction(null, "first", 100_000)).toBe("check-in");
    expect(nextAttendanceAction(state, "second", 159_999)).toBe("duplicate");
    expect(nextAttendanceAction(state, "second", 160_000)).toBe("check-out");
    expect(nextAttendanceAction({ ...state, checkOutRequestId: "second" }, "third", 300_000)).toBe("complete");
  });

  it("returns the original result for retried requests", () => {
    const state = { checkInMillis: 100_000, checkInRequestId: "first", checkOutRequestId: "second" };
    expect(nextAttendanceAction(state, "first", 500_000)).toBe("check-in");
    expect(nextAttendanceAction(state, "second", 500_000)).toBe("check-out");
  });
});
