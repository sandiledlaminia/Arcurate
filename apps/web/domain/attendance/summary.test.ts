import { describe, expect, it } from "vitest";
import { summarizeAttendance as summarize } from "./summary";

const timeZone = "Africa/Mbabane";
const summarizeAttendance = (input: Omit<Parameters<typeof summarize>[0], "timeZone">) => summarize({ timeZone, ...input });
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
  it("decides who is late in the company's own time zone", () => {
    // 06:15 UTC is 08:15 in Eswatini, but 07:15 in Angola.
    const input = {
      day: "2026-11-30", today: "2026-12-01", schedule, checkOut: null, leaveTypes: [],
      checkIn: new Date("2026-11-30T06:15:00Z"),
    };
    expect(summarize({ ...input, timeZone: "Africa/Mbabane" }).statuses).toEqual(["present", "late"]);
    expect(summarize({ ...input, timeZone: "Africa/Luanda" }).statuses).toEqual(["present"]);
  });
});
