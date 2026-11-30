export function parseLeaveNotifications(data: Record<string, unknown> | null): boolean {
  if (data === null) return true;
  if (typeof data.inAppLeaveRequests !== "boolean") {
    throw new Error("Saved notification settings are invalid.");
  }
  return data.inAppLeaveRequests;
}

export type LeaveNotification = {
  id: string;
  employeeName: string;
  leaveType: "annual" | "sick" | "other";
  status: "pending" | "approved" | "declined";
};

export function parseLeaveNotification(id: string, data: Record<string, unknown>): LeaveNotification {
  if (typeof data.employeeName !== "string" || !data.employeeName
      || (data.leaveType !== "annual" && data.leaveType !== "sick" && data.leaveType !== "other")
      || (data.status !== "pending" && data.status !== "approved" && data.status !== "declined")) {
    throw new Error("A leave notification contains invalid request data.");
  }
  return { id, employeeName: data.employeeName, leaveType: data.leaveType, status: data.status };
}

export function unreadNotificationCount(notifications: LeaveNotification[], readIds: ReadonlySet<string>): number {
  return notifications.reduce((count, notification) => count + (readIds.has(notification.id) ? 0 : 1), 0);
}

export function recentLeaveNotifications(notifications: LeaveNotification[]): LeaveNotification[] {
  return notifications.slice(0, 5);
}
