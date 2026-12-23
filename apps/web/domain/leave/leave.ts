// What a valid leave request looks like. Limits match firestore.rules.
import { z } from "zod";
import type { LeaveTypeSettings } from "../companies/settings";

const LEAVE_TYPES = ["annual", "sick", "other"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];
export type LeaveStatus = "pending" | "approved" | "declined";

export const newLeaveRequestSchema = z
  .strictObject({
    leaveType: z.enum(LEAVE_TYPES),
    startDate: z.iso.date("Choose a valid date range."),
    endDate: z.iso.date("Choose a valid date range."),
    reason: z.string().trim().min(1, "Enter a reason for your request.").max(1000, "Use 1,000 characters or fewer."),
    attachmentFileId: z.uuid().optional(), // an uploaded document
  })
  .refine((request) => request.startDate <= request.endDate, "Choose a valid date range.");
export type NewLeaveRequest = z.infer<typeof newLeaveRequestSchema>;

export const leaveReviewSchema = z.strictObject({ status: z.enum(["approved", "declined"]) });

// Annual leave can always be requested. A company can switch the others off.
export function isLeaveTypeEnabled(type: LeaveType, settings: LeaveTypeSettings): boolean {
  if (type === "sick") return settings.sickEnabled;
  if (type === "other") return settings.otherEnabled;
  return true;
}

// As the API returns it. createdAt is ISO text.
export type LeaveRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  attachment: { id: string; name: string } | null;
};
