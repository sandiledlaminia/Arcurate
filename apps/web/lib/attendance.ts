export const ATTENDANCE_TIME_ZONE = "Africa/Johannesburg";
export const DUPLICATE_TAP_MS = 60_000;

export function attendanceDay(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ATTENDANCE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export type AttendanceState = {
  checkInMillis: number;
  checkInRequestId: string;
  checkOutRequestId?: string;
};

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

export function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
