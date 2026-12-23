// The list behind the bell in the dashboard. Each reviewer has their own
// "read" marks.

import type { LeaveStatus, LeaveType } from "./leave";

export type LeaveNotification = {
  id: string; // the leave request's ID
  employeeName: string;
  leaveType: LeaveType;
  status: LeaveStatus;
  read: boolean;
};

export type LeaveNotifications = { enabled: boolean; notifications: LeaveNotification[] };

export function unreadNotificationCount(notifications: LeaveNotification[]): number {
  return notifications.filter((notification) => !notification.read).length;
}

export function recentLeaveNotifications(notifications: LeaveNotification[]): LeaveNotification[] {
  return notifications.slice(0, 5);
}
