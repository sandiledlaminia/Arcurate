import { ATTENDANCE_TIME_ZONE } from "./attendance";

export type AttendanceSchedule = {
  startTime: string;
  workdays: number[];
  dailyHours: number;
};

export type AttendanceStatus = "present" | "absent" | "on leave" | "off" | "sick" | "late";

type SummaryEmployee = { id: string; status: string; startDate: string };

export function attendanceEmployeeIssue(employee: SummaryEmployee, day: string): string | null {
  if (employee.status !== "active") return "Employee is not currently active";
  if (typeof employee.startDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(employee.startDate)) {
    return "Employee start date is missing or invalid";
  }
  const startDate = new Date(`${employee.startDate}T00:00:00Z`);
  if (!Number.isFinite(startDate.getTime()) || startDate.toISOString().slice(0, 10) !== employee.startDate) {
    return "Employee start date is missing or invalid";
  }
  if (employee.startDate > day) return "Date is before employee start date";
  return null;
}

export function attendanceEmployeesForDay<T extends SummaryEmployee>(
  employees: T[], day: string, timesheets: { employeeId: string }[],
): T[] {
  const reportedEmployeeIds = new Set(timesheets.map((sheet) => sheet.employeeId));
  return employees.filter((employee) =>
    attendanceEmployeeIssue(employee, day) === null || reportedEmployeeIds.has(employee.id)
  );
}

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
