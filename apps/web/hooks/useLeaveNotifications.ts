"use client";

import { useCallback } from "react";
import { unreadNotificationCount, type LeaveNotifications } from "@/domain/leave/notifications";
import { can } from "@/domain/permissions/permissions";
import { EVERY_MINUTE, useApiQuery, useMe, useSetApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";

const PATH = "/leave-notifications";

// The bell in the dashboard. Only the owner and HR have one.
export function useLeaveNotifications() {
  const { data: me } = useMe();
  const canReview = me !== undefined && can(me.role, "leaveNotifications.read");
  const { data, error } = useApiQuery<LeaveNotifications>(canReview ? PATH : null, EVERY_MINUTE);
  const setApiData = useSetApiData();
  const notifications = data?.notifications ?? null;

  const markRead = useCallback(async (id: string) => {
    if (notifications?.find((notification) => notification.id === id)?.read) return;
    await api(`${PATH}/${id}/read`, "PUT");
    setApiData<LeaveNotifications>(PATH, (current) => current && {
      ...current,
      notifications: current.notifications.map((item) => item.id === id ? { ...item, read: true } : item),
    });
  }, [notifications, setApiData]);

  const markAllRead = useCallback(async () => {
    const ids = notifications?.filter(({ read }) => !read).map(({ id }) => id) ?? [];
    if (ids.length === 0) return;
    await api(`${PATH}/read`, "PUT", { ids });
    setApiData<LeaveNotifications>(PATH, (current) => current && {
      ...current,
      notifications: current.notifications.map((item) => ids.includes(item.id) ? { ...item, read: true } : item),
    });
  }, [notifications, setApiData]);

  return {
    visible: canReview && data?.enabled !== false,
    notifications,
    unreadCount: notifications && unreadNotificationCount(notifications),
    // Requests nobody has reviewed yet. The menu shows this number.
    waitingCount: notifications && notifications.filter(({ status }) => status === "pending").length,
    markRead,
    markAllRead,
    error: error ? `Could not load leave notifications: ${errorMessage(error, "unknown error")}` : "",
  };
}
