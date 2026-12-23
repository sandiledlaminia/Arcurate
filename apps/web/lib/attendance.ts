// Used by the old /api/attendance route, which the current mobile app calls.
// Remove it with that route in phase 8.

import { localDay } from "@/domain/attendance/clock";

export { nextAttendanceAction } from "@/domain/attendance/clock";

export function attendanceDay(now: Date): string {
  return localDay(now, "Africa/Johannesburg");
}

export function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
