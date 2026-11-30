import { expect, it } from "vitest";
import { parseLeaveNotification, parseLeaveNotifications, recentLeaveNotifications, unreadNotificationCount } from "./notification-settings";

it("defaults to enabled and rejects malformed notification settings", () => {
  expect(parseLeaveNotifications(null)).toBe(true);
  expect(parseLeaveNotifications({ inAppLeaveRequests: false })).toBe(false);
  expect(() => parseLeaveNotifications({ inAppLeaveRequests: "false" })).toThrow();
});

it("shows at most the five most recent requests, preserving their order", () => {
  const notifications = Array.from({ length: 7 }, (_, index) =>
    parseLeaveNotification(String(index), { employeeName: "Alex", leaveType: "annual", status: "pending" })
  );
  expect(recentLeaveNotifications(notifications).map((notification) => notification.id)).toEqual(["0", "1", "2", "3", "4"]);
  expect(recentLeaveNotifications(notifications.slice(0, 2))).toHaveLength(2);
});

it("keeps reviewed requests in notification history and counts unread entries", () => {
  const first = parseLeaveNotification("first", { employeeName: "Alex", leaveType: "annual", status: "approved" });
  const second = parseLeaveNotification("second", { employeeName: "Sam", leaveType: "sick", status: "pending" });
  expect(unreadNotificationCount([first, second], new Set(["first"]))).toBe(1);
  expect(unreadNotificationCount([first, second], new Set(["first", "second"]))).toBe(0);
  expect(() => parseLeaveNotification("bad", { employeeName: "Sam", leaveType: "unknown", status: "pending" })).toThrow();
});
