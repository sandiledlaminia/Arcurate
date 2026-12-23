// The daily attendance summary, in two steps: read everything from the
// database, then add public holidays, which come from another website.

import { and, asc, eq, gte, lte } from "drizzle-orm";
import { localDay } from "../../domain/attendance/clock";
import { summarizeAttendance, type AttendanceDaySummary } from "../../domain/attendance/summary";
import type { Actor } from "../../domain/permissions/permissions";
import { loadPublicHolidays } from "../calendar/holidays";
import { getAttendance, getCalendar } from "../companies/settings";
import { attendanceRecords, calendarEvents, employees, files, leaveRequests, timesheets } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { imageColumns, imageUrl } from "../files/files";
import { getTimeZone } from "./attendance";

export async function readDay(tx: Transaction, actor: Actor, day: string) {
  const { companyId } = actor;
  return {
    day,
    timeZone: await getTimeZone(tx, actor),
    schedule: await getAttendance(tx, actor),
    countryCode: (await getCalendar(tx, actor)).countryCode,
    people: await tx
      .select({ id: employees.id, fullName: employees.fullName, photo: imageColumns })
      .from(employees)
      .leftJoin(files, and(eq(files.companyId, employees.companyId), eq(files.id, employees.photoFileId)))
      .where(and(eq(employees.companyId, companyId), eq(employees.status, "active"), lte(employees.startDate, day)))
      .orderBy(asc(employees.fullName), asc(employees.id)),
    clocks: await tx
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.companyId, companyId), eq(attendanceRecords.day, day))),
    sheets: await tx
      .select()
      .from(timesheets)
      .where(and(eq(timesheets.companyId, companyId), eq(timesheets.day, day))),
    leave: await tx
      .select({ employeeId: leaveRequests.employeeId, leaveType: leaveRequests.leaveType })
      .from(leaveRequests)
      .where(and(
        eq(leaveRequests.companyId, companyId),
        eq(leaveRequests.status, "approved"),
        lte(leaveRequests.startDate, day),
        gte(leaveRequests.endDate, day)
      )),
    companyHolidays: await tx
      .select({ id: calendarEvents.id })
      .from(calendarEvents)
      .where(and(
        eq(calendarEvents.companyId, companyId),
        eq(calendarEvents.category, "holiday"),
        lte(calendarEvents.startDate, day),
        gte(calendarEvents.endDate, day)
      )),
  };
}

export async function summarizeDay(facts: Awaited<ReturnType<typeof readDay>>): Promise<AttendanceDaySummary> {
  const { day, timeZone, schedule, countryCode } = facts;
  if (!schedule) return { missing: "schedule", rows: [] };
  if (!countryCode) return { missing: "country", rows: [] };

  const holiday = facts.companyHolidays.length > 0
    || (await loadPublicHolidays(countryCode, day.slice(0, 4))).some((entry) => entry.date === day);
  const today = localDay(new Date(), timeZone);
  const clocks = new Map(facts.clocks.map((record) => [record.employeeId, record]));
  const hours = new Map(facts.sheets.map((sheet) => [sheet.employeeId, sheet.hours]));

  return {
    missing: null,
    rows: await Promise.all(facts.people.map(async (person) => {
      const record = clocks.get(person.id);
      const rejected = record?.reviewStatus === "rejected";
      const { statuses, overtimeMinutes } = summarizeAttendance({
        day, today, timeZone, schedule, holiday,
        checkIn: rejected ? null : record?.checkInAt ?? null, // rejected times do not count
        checkOut: rejected ? null : record?.checkOutAt ?? null,
        leaveTypes: facts.leave.filter((entry) => entry.employeeId === person.id).map((entry) => entry.leaveType),
      });
      return {
        employeeId: person.id,
        fullName: person.fullName,
        photoUrl: await imageUrl(person.photo),
        checkInAt: record?.checkInAt.toISOString() ?? null,
        checkOutAt: record?.checkOutAt?.toISOString() ?? null,
        rejected,
        hoursReported: hours.get(person.id) ?? null,
        overtimeMinutes,
        statuses,
      };
    })),
  };
}
