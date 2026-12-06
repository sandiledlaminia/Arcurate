import { describe, expect, it } from "vitest";
import { attendanceEmployeeIssue, attendanceEmployeesForDay, parseAttendanceSchedule, summarizeAttendance } from "./attendance-summary";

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
  it("shows reported hours even when an employee would otherwise be filtered out", () => {
    const employees = [
      { id: "active", status: "active", startDate: "2026-11-01" },
      { id: "before-start", status: "active", startDate: "2026-12-01" },
      { id: "inactive", status: "inactive", startDate: "2026-11-01" },
      { id: "missing-start", status: "active", startDate: "" },
      { id: "invalid-start", status: "active", startDate: "2026-02-30" },
      { id: "unreported", status: "inactive", startDate: "2026-11-01" },
    ];
    const day = "2026-11-30";
    const timesheets = [{ employeeId: "before-start", hours: 0 }, { employeeId: "inactive", hours: 8 }, { employeeId: "missing-start", hours: 7.5 }, { employeeId: "invalid-start", hours: 6 }];
    expect(attendanceEmployeesForDay(employees, day, timesheets).map((employee) => employee.id))
      .toEqual(["active", "before-start", "inactive", "missing-start", "invalid-start"]);
    expect(attendanceEmployeeIssue(employees[0], day)).toBeNull();
    expect(attendanceEmployeeIssue(employees[1], day)).toBe("Date is before employee start date");
    expect(attendanceEmployeeIssue(employees[2], day)).toBe("Employee is not currently active");
    expect(attendanceEmployeeIssue(employees[3], day)).toBe("Employee start date is missing or invalid");
    expect(attendanceEmployeeIssue(employees[4], day)).toBe("Employee start date is missing or invalid");
  });
});
