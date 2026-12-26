"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useNotifications } from "@/components/NotificationContext";
import MarkAllRead from "@/components/MarkAllRead";
import NotificationList from "@/components/NotificationList";
import { recentLeaveNotifications } from "@/domain/leave/notifications";

export default function LeaveRequestNotification() {
  const { visible, notifications, unreadCount, error } = useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!visible) return null;
  const label = unreadCount === null ? "Notifications" : `Notifications, ${unreadCount} unread`;

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls="notification-dropdown"
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint"
      >
        <Bell size={18} />
        {unreadCount !== null && unreadCount > 0 && (
          <span aria-hidden="true" className="absolute -right-2 -top-2 rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <section id="notification-dropdown" aria-label="Recent notifications" className="motion-drop ui-panel absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] border border-line bg-surface shadow-lg">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <h2 className="text-sm font-semibold">Recent notifications</h2>
            {!error && <MarkAllRead />}
          </div>
          {error ? <p role="alert" className="px-4 pb-4 text-sm text-danger">{error}</p>
            : !notifications ? <p className="px-4 pb-4 text-sm text-muted">Loading notifications...</p>
              : <div className="max-h-80 overflow-y-auto"><NotificationList notifications={recentLeaveNotifications(notifications)} onNavigate={() => setOpen(false)} /></div>}
          {!error && notifications && notifications.length > 0 && (
            <Link href="/dashboard/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-medium hover-tint">
              View all notifications
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
