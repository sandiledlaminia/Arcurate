export type TimesheetNotification = {
  id: string;
  employeeId: string;
  day: string;
  hours: number;
  updatedAtMs: number;
};

type TimestampLike = { toMillis: () => number };

export function parseTimesheetNotification(id: string, data: Record<string, unknown>): TimesheetNotification {
  const updatedAt = data.updatedAt as TimestampLike | null | undefined;
  if (typeof data.employeeId !== "string" || typeof data.day !== "string" || typeof data.hours !== "number") {
    throw new Error("A timesheet notification contains invalid data.");
  }
  // A just-written document can briefly have no resolved server timestamp.
  const updatedAtMs = updatedAt && typeof updatedAt.toMillis === "function" ? updatedAt.toMillis() : Date.now();
  return { id, employeeId: data.employeeId, day: data.day, hours: data.hours, updatedAtMs };
}

// A timesheet is unread when never opened, or edited after it was last opened.
export function isTimesheetUnread(notification: TimesheetNotification, readAtMs: ReadonlyMap<string, number>): boolean {
  const read = readAtMs.get(notification.id);
  return read === undefined || notification.updatedAtMs > read;
}

export function unreadTimesheetCount(
  notifications: TimesheetNotification[],
  readAtMs: ReadonlyMap<string, number>,
): number {
  return notifications.filter((item) => isTimesheetUnread(item, readAtMs)).length;
}
