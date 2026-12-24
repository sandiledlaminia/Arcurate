// Works out what happened on a day for one employee, from their clock times,
// approved leave, public holidays and the company's schedule.

import type { AttendanceSettings } from "../companies/settings";
import { localTime } from "./clock";

export type AttendanceStatus = "present" | "absent" | "on leave" | "off" | "sick" | "late";

// One line of the day's summary, as the API returns it. Times are ISO text.
export type AttendanceSummaryRow = {
  employeeId: string;
  fullName: string;
  photoUrl: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  rejected: boolean;
  hoursReported: number | null;
  overtimeMinutes: number | null;
  statuses: AttendanceStatus[];
};

// "missing" names the setting that must be filled in first. When public
// holidays could not be checked, nobody is marked absent or late.
export type AttendanceDaySummary = {
  missing: "schedule" | "country" | null;
  holidaysUnknown: boolean;
  rows: AttendanceSummaryRow[];
};

export function summarizeAttendance({
  day, today, timeZone, schedule, checkIn, checkOut, leaveTypes, holiday = false, holidayUnknown = false,
}: {
  day: string;
  today: string;
  timeZone: string;
  schedule: AttendanceSettings;
  checkIn: Date | null;
  checkOut: Date | null;
  leaveTypes: string[];
  holiday?: boolean;
  holidayUnknown?: boolean;
}): { statuses: AttendanceStatus[]; overtimeMinutes: number | null } {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const workingDay = schedule.workdays.includes(weekday) && !holiday;
  const statuses: AttendanceStatus[] = [];
  if (checkIn) statuses.push("present");
  if (!workingDay) statuses.push("off");
  if (leaveTypes.some((type) => type === "annual" || type === "other")) statuses.push("on leave");
  if (leaveTypes.includes("sick")) statuses.push("sick");
  if (checkIn && workingDay && !holidayUnknown && localTime(checkIn, timeZone) > schedule.startTime) statuses.push("late");
  if (workingDay && !holidayUnknown && day < today && !checkIn && leaveTypes.length === 0) statuses.push("absent");
  const durationMinutes = checkIn && checkOut ? (checkOut.getTime() - checkIn.getTime()) / 60_000 : null;
  return {
    statuses,
    overtimeMinutes: durationMinutes !== null && durationMinutes >= 0
      ? Math.max(0, Math.round(durationMinutes - schedule.dailyHours * 60))
      : null,
  };
}
