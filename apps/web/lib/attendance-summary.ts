import { ATTENDANCE_TIME_ZONE } from "./attendance";

export type AttendanceSchedule = {
  startTime: string;
  workdays: number[];
  dailyHours: number;
};

export type AttendanceStatus = "present" | "absent" | "on leave" | "off" | "sick" | "late";

export function parseAttendanceSchedule(data: Record<string, unknown> | null): AttendanceSchedule | null {
  if (data === null) return null;
  const { startTime, workdays, dailyHours } = data;
  if (typeof startTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
    || !Array.isArray(workdays) || workdays.length === 0 || workdays.length > 7
    || !workdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    || new Set(workdays).size !== workdays.length
    || typeof dailyHours !== "number" || !Number.isFinite(dailyHours) || dailyHours <= 0 || dailyHours > 24) {
    throw new Error("Saved attendance schedule is invalid.");
  }
  return { startTime, workdays, dailyHours };
}

function localTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ATTENDANCE_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date);
}

export function summarizeAttendance({
  day, today, schedule, checkIn, checkOut, leaveTypes, holiday = false,
}: {
  day: string;
  today: string;
  schedule: AttendanceSchedule;
  checkIn: Date | null;
  checkOut: Date | null;
  leaveTypes: string[];
  holiday?: boolean;
}): { statuses: AttendanceStatus[]; overtimeMinutes: number | null } {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const workingDay = schedule.workdays.includes(weekday) && !holiday;
  const statuses: AttendanceStatus[] = [];
  if (checkIn) statuses.push("present");
  if (!workingDay) statuses.push("off");
  if (leaveTypes.some((type) => type === "annual" || type === "other")) statuses.push("on leave");
  if (leaveTypes.includes("sick")) statuses.push("sick");
  if (checkIn && workingDay && localTime(checkIn) > schedule.startTime) statuses.push("late");
  if (workingDay && day < today && !checkIn && leaveTypes.length === 0) statuses.push("absent");
  const durationMinutes = checkIn && checkOut ? (checkOut.getTime() - checkIn.getTime()) / 60_000 : null;
  return {
    statuses,
    overtimeMinutes: durationMinutes !== null && durationMinutes >= 0
      ? Math.max(0, Math.round(durationMinutes - schedule.dailyHours * 60))
      : null,
  };
}
