"use client";

import { Card } from "@/components/ui";
import NotificationList from "@/components/NotificationList";
import { useNotifications } from "@/components/NotificationContext";

export default function NotificationsPage() {
  const { visible, requests, readIds, error } = useNotifications();
  return (
    <main className="max-w-3xl">
      <h2 className="mb-2 text-xl font-semibold">Notification history</h2>
      <p className="mb-5 text-sm text-muted">Your read status is private to your account.</p>
      <Card className="!p-0">
        {error ? <p role="alert" className="p-4 text-sm text-danger">{error}</p>
          : !visible ? <p className="p-4 text-sm text-muted">Leave notifications are not enabled for this account.</p>
            : !requests || !readIds ? <p className="p-4 text-sm text-muted">Loading notifications...</p>
              : <NotificationList notifications={requests} />}
      </Card>
    </main>
  );
}
