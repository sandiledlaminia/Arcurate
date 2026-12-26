import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { Problem } from "../../domain/errors";
import { isLeaveTypeEnabled, type LeaveRequest, type NewLeaveRequest } from "../../domain/leave/leave";
import type { LeaveNotifications } from "../../domain/leave/notifications";
import { isOwnRecord, type Actor } from "../../domain/permissions/permissions";
import { getLeaveTypes, getNotifications } from "../companies/settings";
import { employees, files, leaveNotificationReads, leaveRequests } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { claimAttachment } from "../files/files";

export const LEAVE_NOT_FOUND = "Leave request not found.";
const MAX_NOTIFICATIONS = 200;

const columns = {
  id: leaveRequests.id,
  employeeId: leaveRequests.employeeId,
  employeeName: leaveRequests.employeeName,
  leaveType: leaveRequests.leaveType,
  startDate: leaveRequests.startDate,
  endDate: leaveRequests.endDate,
  reason: leaveRequests.reason,
  status: leaveRequests.status,
  createdAt: leaveRequests.createdAt,
};

// Newest first. Pass an employee's ID for theirs only.
async function readLeave(tx: Transaction, actor: Actor, employeeId?: string): Promise<LeaveRequest[]> {
  const rows = await tx
    .select({ ...columns, attachment: { id: files.id, name: files.originalName } })
    .from(leaveRequests)
    .leftJoin(files, and(eq(files.companyId, leaveRequests.companyId), eq(files.id, leaveRequests.attachmentFileId)))
    .where(and(
      eq(leaveRequests.companyId, actor.companyId),
      employeeId ? eq(leaveRequests.employeeId, employeeId) : undefined
    ))
    .orderBy(desc(leaveRequests.createdAt), desc(leaveRequests.id));
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

export function listLeave(tx: Transaction, actor: Actor) {
  return readLeave(tx, actor);
}

// The employee comes from the sign-in, never from the request.
export function listOwnLeave(tx: Transaction, actor: Actor) {
  return readLeave(tx, actor, actor.employeeId!);
}

export async function requestLeave(tx: Transaction, actor: Actor, input: NewLeaveRequest): Promise<LeaveRequest> {
  if (!isLeaveTypeEnabled(input.leaveType, await getLeaveTypes(tx, actor))) {
    throw new Problem(
      "conflict",
      "leave_type_unavailable",
      "This leave type is unavailable. Select an enabled leave type."
    );
  }
  const employeeId = actor.employeeId!;
  const attachment = input.attachmentFileId ? await claimAttachment(tx, actor, input.attachmentFileId) : null;
  const [employee] = await tx
    .select({ fullName: employees.fullName })
    .from(employees)
    .where(and(eq(employees.companyId, actor.companyId), eq(employees.id, employeeId)));
  const [created] = await tx
    .insert(leaveRequests)
    .values({
      companyId: actor.companyId, employeeId, employeeName: employee.fullName, requestedBy: actor.uid, ...input,
    })
    .returning(columns);
  return { ...created, createdAt: created.createdAt.toISOString(), attachment };
}

// Only a pending request can be decided. If two reviewers answer at the same
// moment, the first one wins and the second is told.
export async function reviewLeave(tx: Transaction, actor: Actor, id: string, status: "approved" | "declined") {
  const isThisRequest = and(eq(leaveRequests.companyId, actor.companyId), eq(leaveRequests.id, id));
  const [request] = await tx.select({ employeeId: leaveRequests.employeeId }).from(leaveRequests).where(isThisRequest);
  if (!request) throw new Problem("not_found", "not_found", LEAVE_NOT_FOUND);
  if (isOwnRecord(actor, request.employeeId)) {
    throw new Problem("forbidden", "own_request", "You cannot review your own leave. Ask the owner or another HR user.");
  }
  const changed = await tx
    .update(leaveRequests)
    .set({ status, reviewedBy: actor.uid, reviewedAt: new Date() })
    .where(and(isThisRequest, eq(leaveRequests.status, "pending")))
    .returning({ id: leaveRequests.id });
  if (changed.length === 0) {
    throw new Problem("conflict", "already_reviewed", "This request has already been reviewed.");
  }
  return { id, status };
}

export async function listLeaveNotifications(tx: Transaction, actor: Actor): Promise<LeaveNotifications> {
  const { inAppLeaveRequests } = await getNotifications(tx, actor);
  if (!inAppLeaveRequests) return { enabled: false, notifications: [] };
  const rows = await tx
    .select({
      id: leaveRequests.id,
      employeeName: leaveRequests.employeeName,
      leaveType: leaveRequests.leaveType,
      status: leaveRequests.status,
      readAt: leaveNotificationReads.readAt,
    })
    .from(leaveRequests)
    .leftJoin(leaveNotificationReads, and(
      eq(leaveNotificationReads.companyId, leaveRequests.companyId),
      eq(leaveNotificationReads.leaveRequestId, leaveRequests.id),
      eq(leaveNotificationReads.firebaseUid, actor.uid) // each reviewer has their own marks
    ))
    .where(and(
      eq(leaveRequests.companyId, actor.companyId),
      actor.employeeId ? ne(leaveRequests.employeeId, actor.employeeId) : undefined // not their own requests
    ))
    .orderBy(desc(leaveRequests.createdAt), desc(leaveRequests.id))
    .limit(MAX_NOTIFICATIONS);
  return {
    enabled: true,
    notifications: rows.map(({ readAt, ...row }) => ({ ...row, read: readAt !== null })),
  };
}

export async function markLeaveNotificationRead(tx: Transaction, actor: Actor, leaveRequestId: string) {
  const [request] = await tx
    .select({ id: leaveRequests.id })
    .from(leaveRequests)
    .where(and(eq(leaveRequests.companyId, actor.companyId), eq(leaveRequests.id, leaveRequestId)));
  if (!request) throw new Problem("not_found", "not_found", LEAVE_NOT_FOUND);
  await tx
    .insert(leaveNotificationReads)
    .values({ companyId: actor.companyId, firebaseUid: actor.uid, leaveRequestId })
    .onConflictDoNothing();
  return { id: leaveRequestId, read: true };
}

// Skips any ID that is not one of this company's requests.
export async function markLeaveNotificationsRead(tx: Transaction, actor: Actor, ids: string[]) {
  const requests = await tx
    .select({ id: leaveRequests.id })
    .from(leaveRequests)
    .where(and(eq(leaveRequests.companyId, actor.companyId), inArray(leaveRequests.id, ids)));
  if (requests.length > 0) {
    await tx
      .insert(leaveNotificationReads)
      .values(requests.map(({ id }) => ({ companyId: actor.companyId, firebaseUid: actor.uid, leaveRequestId: id })))
      .onConflictDoNothing();
  }
  return { ids: requests.map(({ id }) => id) };
}
