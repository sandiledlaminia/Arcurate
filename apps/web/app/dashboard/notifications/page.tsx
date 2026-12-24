"use client";

import { Card, CardHeader } from "@/components/ui";
import NotificationList from "@/components/NotificationList";
import { useNotifications } from "@/components/NotificationContext";

export default function NotificationsPage() {
  const { visible, notifications, error } = useNotifications();
  return (
    <main className="page">
      <Card flush className="flex-1">
        <CardHeader title="Leave requests" note="Only you can see which ones you have read." />
        {error ? <p role="alert" className="p-4 text-sm text-danger">{error}</p>
          : !visible ? <p className="p-4 text-sm text-muted">Leave notifications are not enabled for this account.</p>
            : !notifications ? <p className="p-4 text-sm text-muted">Loading notifications...</p>
              : <NotificationList notifications={notifications} />}
      </Card>
    </main>
  );
}
