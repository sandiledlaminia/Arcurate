"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardClock } from "lucide-react";
import { useTimesheetNotifications } from "@/hooks/useTimesheetNotifications";
import { isTimesheetUnread, type TimesheetNotification as Item } from "@/lib/timesheet-notifications";

export default function TimesheetNotification({ tenantId }: { tenantId: string }) {
  const { visible, items, reads, names, unreadCount, markRead, error } = useTimesheetNotifications(tenantId);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!visible) return null;

  async function openItem(item: Item) {
    setActionError("");
    try {
      await markRead(item.id);
      setOpen(false);
      router.push(`/dashboard/attendance?day=${item.day}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not mark the notification as read.");
    }
  }

  const label = unreadCount === null ? "Timesheet notifications" : `Timesheet notifications, ${unreadCount} unread`;
  return (
    <div ref={containerRef} className="relative">
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen((current) => !current)}
        className="relative flex h-8 w-8 items-center justify-center border border-line bg-surface text-muted hover-tint">
        <ClipboardClock size={18} />
        {unreadCount !== null && unreadCount > 0 && (
          <span aria-hidden="true" className="absolute -right-2 -top-2 rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <section aria-label="Recent timesheets" className="ui-panel absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] border border-line bg-surface shadow-lg">
          <h2 className="px-4 py-3 text-sm font-semibold">Timesheet updates</h2>
          {(error || actionError) ? <p role="alert" className="px-4 pb-4 text-sm text-danger">{error || actionError}</p>
            : !items || !reads ? <p className="px-4 pb-4 text-sm text-muted">Loading...</p>
              : items.length === 0 ? <p className="px-4 pb-4 text-sm text-muted">No timesheets submitted yet.</p>
                : <ul className="max-h-80 overflow-y-auto">
                  {items.slice(0, 8).map((item) => (
                    <li key={item.id} className="border-t border-line">
                      <button type="button" onClick={() => void openItem(item)} className="block w-full px-4 py-3 text-left hover-tint">
                        <span className="flex items-start justify-between gap-3 text-sm">
                          <span className="font-medium">{names[item.employeeId] || "An employee"} submitted a timesheet</span>
                          {isTimesheetUnread(item, reads) && <span className="shrink-0 text-xs font-semibold tone-accent">Unread</span>}
                        </span>
                        <span className="mt-1 block text-xs text-muted">{item.day} · {item.hours} hours</span>
                      </button>
                    </li>
                  ))}
                </ul>}
        </section>
      )}
    </div>
  );
}
