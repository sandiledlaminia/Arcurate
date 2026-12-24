"use client";

import { useRef, useState, type FormEvent } from "react";
import { localDay } from "@/domain/attendance/clock";
import { parseTimesheetHours, type Timesheet } from "@/domain/attendance/timesheet";
import { Card, Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";

export default function EmployeeAttendancePage() {
  const timeZone = useMe().data?.company.timeZone ?? "UTC";
  const { data, error: queryError, isPending: loading } = useApiQuery<{ timesheets: Timesheet[] }>("/me/timesheets");
  const refreshApiData = useRefreshApiData();
  const entries = data?.timesheets ?? [];
  const loadError = queryError ? `Could not load timesheets: ${errorMessage(queryError, "unknown error")}` : "";
  const [day, setDay] = useState("");
  const [hours, setHours] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [clocking, setClocking] = useState(false);
  const [clockMessage, setClockMessage] = useState("");
  const [clockError, setClockError] = useState("");
  const clockRequestIds = useRef<Record<string, string>>({});

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const parsedHours = parseTimesheetHours(hours);
    if (!day || parsedHours === null) {
      setError("Choose a date and enter 0–24 hours with at most two decimal places.");
      return;
    }
    setSaving(true);
    try {
      await api(`/me/timesheets/${day}`, "PUT", { hours: parsedHours });
      void refreshApiData("/me/timesheets");
      setMessage("Timesheet saved. Saving the same date again updates it.");
    } catch (err) {
      setError(errorMessage(err, "Could not save your timesheet."));
    } finally {
      setSaving(false);
    }
  }

  async function clock(action: "check-in" | "check-out") {
    setClockMessage("");
    setClockError("");
    setClocking(true);
    try {
      // Kept until it succeeds, so pressing again after a fault is not a second clock.
      // The day is part of the name, so tomorrow's clock-in is never taken for today's.
      const attempt = `${localDay(new Date(), timeZone)} ${action}`;
      const requestId = clockRequestIds.current[attempt] ?? crypto.randomUUID();
      clockRequestIds.current[attempt] = requestId;
      const result = await api<{ day: string }>("/me/attendance", "POST", { action, requestId });
      delete clockRequestIds.current[attempt];
      setClockMessage(`${action === "check-in" ? "Checked in" : "Checked out"} for ${result.day}. This is unverified and subject to review.`);
    } catch (err) {
      setClockError(errorMessage(err, "Could not mark attendance."));
    } finally {
      setClocking(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <h2 className="mb-2 text-lg font-semibold">Clock in or out</h2>
        <p className="mb-4 text-sm text-muted">Attendance is unverified and subject to HR review. Days use {timeZone} time.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonPrimary} disabled={clocking} onClick={() => void clock("check-in")}>Clock in</button>
          <button type="button" className={buttonSecondary} disabled={clocking} onClick={() => void clock("check-out")}>Clock out</button>
        </div>
        {clockError && <p role="alert" className="mt-3 text-sm text-danger">{clockError}</p>}
        {clockMessage && <p role="status" className="mt-3 text-sm">{clockMessage}</p>}
      </Card>
      <Card>
        <h2 className="mb-4 text-lg font-semibold">Daily timesheet</h2>
        <p className="mb-4 text-sm text-muted">Enter decimal hours for each day. You can edit past days.</p>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <input className="field" type="date" value={day} onChange={(event) => setDay(event.target.value)} required />
          </Field>
          <Field label="Hours" hint="For example, 7.5 means 7 hours 30 minutes.">
            <input className="field" type="number" min="0" max="24" step="0.01" value={hours} onChange={(event) => setHours(event.target.value)} required />
          </Field>
          <div className="sm:col-span-2">
            {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
            {message && <p role="status" className="mb-2 text-sm">{message}</p>}
            <button className={buttonPrimary} disabled={saving}>{saving ? "Saving…" : "Save hours"}</button>
          </div>
        </form>
      </Card>
      <Card>
        <h2 className="mb-4 text-lg font-semibold">Your timesheets</h2>
        {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
        {loading && <p className="text-sm text-muted">Loading timesheets…</p>}
        {!loading && !loadError && entries.length === 0 && <p className="text-sm text-muted">No timesheets yet.</p>}
        <ul className="divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.day} className="flex items-center justify-between gap-4 py-3">
              <span>{entry.day} · {entry.hours} hours</span>
              <button type="button" className={buttonSecondary} onClick={() => { setDay(entry.day); setHours(String(entry.hours)); setMessage(""); }}>Edit</button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
