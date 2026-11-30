"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useNotifications } from "@/components/NotificationContext";
import type { LeaveNotification } from "@/lib/notification-settings";

const leaveLabels = { annual: "Annual leave", sick: "Sick leave", other: "Other leave" };

export default function NotificationList({
  notifications,
  onNavigate,
}: {
  notifications: LeaveNotification[];
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { readIds, markRead } = useNotifications();
  const [openingId, setOpeningId] = useState("");
  const [error, setError] = useState("");

  async function openNotification(notification: LeaveNotification) {
    if (openingId) return;
    setOpeningId(notification.id);
    setError("");
    try {
      await markRead(notification.id);
      onNavigate?.();
      router.push("/dashboard/leave");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark the notification as read.");
    } finally {
      setOpeningId("");
    }
  }

  if (!notifications.length) return <p className="p-4 text-sm text-muted">No notifications yet.</p>;

  return (
    <div>
      {error && <p role="alert" className="px-4 pt-3 text-sm text-danger">{error}</p>}
      <ul>
        {notifications.map((notification) => {
          const unread = !readIds?.has(notification.id);
          return (
            <li key={notification.id} className="border-t border-line">
              <button
                type="button"
                onClick={() => void openNotification(notification)}
                disabled={!!openingId}
                className="block w-full px-4 py-3 text-left hover-tint disabled:opacity-60"
              >
                <span className="flex items-start justify-between gap-3 text-sm">
                  <span className="font-medium">{notification.employeeName} submitted a leave request</span>
                  {unread && <span className="shrink-0 text-xs font-semibold tone-accent">Unread</span>}
                </span>
                <span className="mt-1 block text-xs text-muted">
                  {leaveLabels[notification.leaveType]} · {notification.status}
                  {openingId === notification.id && " · Opening..."}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
