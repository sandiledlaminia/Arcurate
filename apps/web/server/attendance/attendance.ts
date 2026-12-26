// Door tags, clocking in and out, reviews and timesheets.

import { and, asc, desc, eq } from "drizzle-orm";
import {
  findClockProblem,
  localDay,
  nextAttendanceAction,
  type AttendanceRecord,
  type AttendanceTag,
  type ClockInput,
} from "../../domain/attendance/clock";
import type { Timesheet } from "../../domain/attendance/timesheet";
import { Problem } from "../../domain/errors";
import { isOwnRecord, type Actor } from "../../domain/permissions/permissions";
import { attendanceRecords, attendanceRequests, attendanceTags, companies, employees, timesheets } from "../db/schema";
import type { Transaction } from "../db/transaction";

export const TAG_NOT_FOUND = "Door tag not found.";
export const RECORD_NOT_FOUND = "Attendance record not found.";
const MAX_RECORDS = 100;

export async function getTimeZone(tx: Transaction, actor: Actor): Promise<string> {
  const [company] = await tx
    .select({ timeZone: companies.timeZone })
    .from(companies)
    .where(eq(companies.id, actor.companyId));
  if (!company?.timeZone) {
    throw new Problem("conflict", "setup_required", "Finish setting up your company first.");
  }
  return company.timeZone;
}

// Door tags -----------------------------------------------------------------

const tagColumns = { id: attendanceTags.id, name: attendanceTags.name, active: attendanceTags.active };

export function listTags(tx: Transaction, actor: Actor): Promise<AttendanceTag[]> {
  return tx
    .select(tagColumns)
    .from(attendanceTags)
    .where(eq(attendanceTags.companyId, actor.companyId))
    .orderBy(asc(attendanceTags.createdAt), asc(attendanceTags.id));
}

export async function createTag(tx: Transaction, actor: Actor, name: string): Promise<AttendanceTag> {
  const [tag] = await tx
    .insert(attendanceTags)
    .values({ companyId: actor.companyId, name, createdBy: actor.uid })
    .returning(tagColumns);
  return tag;
}

export async function revokeTag(tx: Transaction, actor: Actor, id: string): Promise<AttendanceTag> {
  const [tag] = await tx
    .update(attendanceTags)
    .set({ active: false })
    .where(and(eq(attendanceTags.companyId, actor.companyId), eq(attendanceTags.id, id)))
    .returning(tagColumns);
  if (!tag) throw new Problem("not_found", "not_found", TAG_NOT_FOUND);
  return tag;
}

// Clocking in and out -------------------------------------------------------

export async function clock(tx: Transaction, actor: Actor, input: ClockInput, now = new Date()) {
  const { companyId } = actor;
  const employeeId = actor.employeeId!;
  const tagId = "tagId" in input ? input.tagId : null;
  const wanted = "action" in input ? input.action : null;
  const { requestId } = input;

  if (tagId) {
    // The link's company is only compared. It never chooses the company.
    const [tag] = await tx
      .select({ active: attendanceTags.active })
      .from(attendanceTags)
      .where(and(eq(attendanceTags.companyId, companyId), eq(attendanceTags.id, tagId)));
    if (("companyId" in input && input.companyId !== companyId) || !tag?.active) {
      throw new Problem("forbidden", "tag_not_allowed", "This tag or employee account is not authorized.");
    }
  }

  // Locking the employee makes taps at the same moment wait for each other.
  const [employee] = await tx
    .select({ fullName: employees.fullName })
    .from(employees)
    .where(and(eq(employees.companyId, companyId), eq(employees.id, employeeId)))
    .for("update");

  // A retry of an earlier request gets the same answer again.
  const [previous] = await tx
    .select()
    .from(attendanceRequests)
    .where(and(
      eq(attendanceRequests.companyId, companyId),
      eq(attendanceRequests.firebaseUid, actor.uid),
      eq(attendanceRequests.requestId, requestId)
    ));
  if (previous) {
    if (previous.employeeId !== employeeId || previous.tagId !== tagId || previous.requestedAction !== wanted) {
      throw new Problem("conflict", "request_id_used", "This request ID has already been used.");
    }
    return { action: previous.action, day: previous.day };
  }

  const day = localDay(now, await getTimeZone(tx, actor));
  const [record] = await tx
    .select()
    .from(attendanceRecords)
    .where(and(
      eq(attendanceRecords.companyId, companyId),
      eq(attendanceRecords.employeeId, employeeId),
      eq(attendanceRecords.day, day)
    ));
  const existing = record
    ? {
        checkInMillis: record.checkInAt.getTime(),
        checkInRequestId: record.checkInRequestId,
        checkOutRequestId: record.checkOutRequestId ?? undefined,
      }
    : null;

  if (wanted) {
    const problem = findClockProblem(existing, wanted);
    if (problem) throw new Problem("conflict", "clock_refused", problem);
  }
  const action = wanted ?? nextAttendanceAction(existing, requestId, now.getTime());

  await tx.insert(attendanceRequests).values({
    companyId, firebaseUid: actor.uid, requestId, employeeId, tagId, requestedAction: wanted, action, day,
  });
  if (action === "check-in") {
    await tx.insert(attendanceRecords).values({
      companyId, employeeId, employeeName: employee.fullName, firebaseUid: actor.uid, day,
      checkInAt: now, checkInRequestId: requestId, checkInTagId: tagId,
    });
  } else if (action === "check-out") {
    // A new time needs a new review, even if the check-in was approved.
    await tx
      .update(attendanceRecords)
      .set({
        checkOutAt: now, checkOutRequestId: requestId, checkOutTagId: tagId,
        reviewStatus: "pending", reviewedBy: null, reviewedAt: null,
      })
      .where(and(eq(attendanceRecords.companyId, companyId), eq(attendanceRecords.id, record.id)));
  }
  return { action, day };
}

// Reviews -------------------------------------------------------------------

export async function listRecords(tx: Transaction, actor: Actor): Promise<AttendanceRecord[]> {
  const rows = await tx
    .select({
      id: attendanceRecords.id,
      employeeId: attendanceRecords.employeeId,
      employeeName: attendanceRecords.employeeName,
      day: attendanceRecords.day,
      checkInAt: attendanceRecords.checkInAt,
      checkOutAt: attendanceRecords.checkOutAt,
      reviewStatus: attendanceRecords.reviewStatus,
    })
    .from(attendanceRecords)
    .where(eq(attendanceRecords.companyId, actor.companyId))
    .orderBy(desc(attendanceRecords.day), desc(attendanceRecords.checkInAt), asc(attendanceRecords.id))
    .limit(MAX_RECORDS);
  return rows.map((row) => ({
    ...row, checkInAt: row.checkInAt.toISOString(), checkOutAt: row.checkOutAt?.toISOString() ?? null,
  }));
}

export async function reviewRecord(tx: Transaction, actor: Actor, id: string, status: "approved" | "rejected") {
  const isThisRecord = and(eq(attendanceRecords.companyId, actor.companyId), eq(attendanceRecords.id, id));
  const [record] = await tx
    .select({ employeeId: attendanceRecords.employeeId })
    .from(attendanceRecords)
    .where(isThisRecord);
  if (!record) throw new Problem("not_found", "not_found", RECORD_NOT_FOUND);
  if (isOwnRecord(actor, record.employeeId)) {
    throw new Problem("forbidden", "own_record", "You cannot review your own clock records. Ask the owner or another HR user.");
  }
  const changed = await tx
    .update(attendanceRecords)
    .set({ reviewStatus: status, reviewedBy: actor.uid, reviewedAt: new Date() })
    .where(and(isThisRecord, eq(attendanceRecords.reviewStatus, "pending")))
    .returning({ id: attendanceRecords.id });
  if (changed.length === 0) {
    throw new Problem("conflict", "already_reviewed", "This record has already been reviewed.");
  }
  return { id, reviewStatus: status };
}

// Timesheets ----------------------------------------------------------------

export function listOwnTimesheets(tx: Transaction, actor: Actor): Promise<Timesheet[]> {
  return tx
    .select({ day: timesheets.day, hours: timesheets.hours })
    .from(timesheets)
    .where(and(eq(timesheets.companyId, actor.companyId), eq(timesheets.employeeId, actor.employeeId!)))
    .orderBy(desc(timesheets.day));
}

export async function saveOwnTimesheet(tx: Transaction, actor: Actor, day: string, hours: number): Promise<Timesheet> {
  const values = { hours, updatedBy: actor.uid, updatedAt: new Date() };
  await tx
    .insert(timesheets)
    .values({ companyId: actor.companyId, employeeId: actor.employeeId!, day, ...values })
    .onConflictDoUpdate({ target: [timesheets.companyId, timesheets.employeeId, timesheets.day], set: values });
  return { day, hours };
}
