import { describe, expect, it } from "vitest";
import { parseAttendanceSchedule, summarizeAttendance } from "./attendance-summary";

const schedule = { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8 };

describe("attendance summary", () => {
  it("combines late, present and sick and computes overtime from clock records", () => {
    expect(summarizeAttendance({
      day: "2026-11-30", today: "2026-12-01", schedule,
      checkIn: new Date("2026-11-30T06:15:00Z"),
      checkOut: new Date("2026-11-30T15:00:00Z"), leaveTypes: ["sick"],
    })).toEqual({ statuses: ["present", "sick", "late"], overtimeMinutes: 45 });
  });
  it("does not mark today or approved leave as absent and supports work on days off", () => {
    expect(summarizeAttendance({ day: "2026-11-30", today: "2026-11-30", schedule, checkIn: null, checkOut: null, leaveTypes: [] }).statuses).toEqual([]);
    expect(summarizeAttendance({ day: "2026-11-30", today: "2026-12-01", schedule, checkIn: null, checkOut: null, leaveTypes: ["annual"] }).statuses).toEqual(["on leave"]);
    expect(summarizeAttendance({ day: "2026-11-30", today: "2026-12-01", schedule, checkIn: null, checkOut: null, leaveTypes: [] }).statuses).toEqual(["absent"]);
    expect(summarizeAttendance({ day: "2026-11-29", today: "2026-12-01", schedule, checkIn: new Date("2026-11-29T06:00:00Z"), checkOut: null, leaveTypes: [] }).statuses).toEqual(["present", "off"]);
    expect(summarizeAttendance({ day: "2026-11-30", today: "2026-12-01", schedule, checkIn: null, checkOut: null, leaveTypes: [], holiday: true }).statuses).toEqual(["off"]);
  });
  it("rejects malformed or duplicate schedule days", () => {
    expect(parseAttendanceSchedule(null)).toBeNull();
    expect(() => parseAttendanceSchedule({ ...schedule, workdays: [1, 1] })).toThrow();
    expect(() => parseAttendanceSchedule({ ...schedule, startTime: "25:00" })).toThrow();
  });
});
