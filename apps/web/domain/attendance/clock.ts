// Clocking in and out. Each employee has one check-in and one check-out per
// day, and "day" means the day in the company's own time zone.

import { z } from "zod";

export const DUPLICATE_TAP_MS = 60_000;

// The calendar day, as YYYY-MM-DD.
export function localDay(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

// The time of day, as HH:MM.
export function localTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(date);
}

export type AttendanceState = {
  checkInMillis: number;
  checkInRequestId: string;
  checkOutRequestId?: string;
};

// A door tag has no in or out button, so the earlier taps decide.
export function nextAttendanceAction(
  existing: AttendanceState | null,
  requestId: string,
  nowMillis: number,
): "check-in" | "check-out" | "duplicate" | "complete" {
  if (!existing) return "check-in";
  if (existing.checkInRequestId === requestId) return "check-in";
  if (existing.checkOutRequestId === requestId) return "check-out";
  if (existing.checkOutRequestId) return "complete";
  if (nowMillis - existing.checkInMillis < DUPLICATE_TAP_MS) return "duplicate";
  return "check-out";
}

// The portal's buttons say which action they want. Returns why it is refused.
export function findClockProblem(
  existing: { checkOutRequestId?: string } | null,
  wanted: "check-in" | "check-out"
): string | null {
  if (wanted === "check-in") return existing ? "You have already checked in today." : null;
  if (!existing) return "Check in before checking out.";
  return existing.checkOutRequestId ? "You have already checked out today." : null;
}

const requestId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, "Invalid attendance link or request.");

// Either a button press or a door tag, never both. requestId stays the same
// when a tap is retried, so a retry is never counted twice.
export const clockSchema = z.union(
  [
    z.strictObject({ requestId, action: z.enum(["check-in", "check-out"]) }),
    z.strictObject({ requestId, tagId: z.uuid(), companyId: z.uuid() }),
  ],
  "Invalid attendance link or request."
);
export type ClockInput = z.infer<typeof clockSchema>;

export const newTagSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a door name.").max(120, "Use 120 characters or fewer."),
});

export const attendanceReviewSchema = z.strictObject({ status: z.enum(["approved", "rejected"]) });

// As the API returns them. Times are ISO text.
export type AttendanceTag = { id: string; name: string; active: boolean };

export type AttendanceRecord = {
  id: string;
  employeeId: string;
  employeeName: string;
  day: string;
  checkInAt: string;
  checkOutAt: string | null;
  reviewStatus: "pending" | "approved" | "rejected";
};
