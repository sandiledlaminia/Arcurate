import { expect, it } from "vitest";
import { recentLeaveNotifications, unreadNotificationCount, type LeaveNotification } from "./notifications";

const make = (id: string, read = false): LeaveNotification => ({
  id, employeeName: "Alex", leaveType: "annual", status: "approved", read,
});

it("shows at most the five most recent requests, preserving their order", () => {
  const notifications = Array.from({ length: 7 }, (_, index) => make(String(index)));
  expect(recentLeaveNotifications(notifications).map((notification) => notification.id)).toEqual(["0", "1", "2", "3", "4"]);
  expect(recentLeaveNotifications(notifications.slice(0, 2))).toHaveLength(2);
});

it("counts unread entries, including reviewed requests", () => {
  expect(unreadNotificationCount([make("first", true), make("second")])).toBe(1);
  expect(unreadNotificationCount([make("first", true), make("second", true)])).toBe(0);
});
