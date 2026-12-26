"use client";

import { useState } from "react";
import BusyLabel from "@/components/BusyLabel";
import { useNotifications } from "@/components/NotificationContext";
import { errorMessage } from "@/lib/api";

// Hidden when there is nothing left to read.
export default function MarkAllRead() {
  const { unreadCount, markAllRead } = useNotifications();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!unreadCount) return null;

  async function handleClick() {
    setBusy(true);
    setError("");
    try {
      await markAllRead();
    } catch (err) {
      setError(errorMessage(err, "Could not mark them as read."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-right">
      <button type="button" onClick={handleClick} disabled={busy} className="square text-sm text-muted underline underline-offset-2 hover:text-[var(--text)] disabled:opacity-50">
        <BusyLabel busy={busy} label="Marking">Mark all as read</BusyLabel>
      </button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
