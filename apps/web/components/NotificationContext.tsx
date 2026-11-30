"use client";

import { createContext, useContext } from "react";
import type { useLeaveNotifications } from "@/hooks/useLeaveNotifications";

type Notifications = ReturnType<typeof useLeaveNotifications>;

export const NotificationContext = createContext<Notifications | null>(null);

export function useNotifications() {
  const notifications = useContext(NotificationContext);
  if (!notifications) throw new Error("Notifications must be rendered inside the dashboard.");
  return notifications;
}
