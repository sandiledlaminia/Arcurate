"use client";

import { useRef, useState, type FormEvent } from "react";
import BusyLabel from "@/components/BusyLabel";
import { localDay } from "@/domain/attendance/clock";
import { parseTimesheetHours, type Timesheet } from "@/domain/attendance/timesheet";
import { Card, CardHeader, Field, buttonPrimary, buttonSecondary, buttonSmall } from "@/components/ui";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate } from "@/lib/calendar";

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
      setClockMessage(`${action === "check-in" ? "Checked in" : "Checked out"} for ${formatCalendarDate(result.day)}. HR will review it.`);
    } catch (err) {
      setClockError(errorMessage(err, "Could not mark attendance."));
    } finally {
      setClocking(false);
    }
  }

  return (
    <div className="grid flex-1 grid-cols-1 gap-5 max-xl:auto-rows-min xl:grid-cols-[26rem_minmax(0,1fr)]">
      <div className="page-column">
        <Card flush>
          <CardHeader title="Clock in or out" note={`HR reviews every record. Times are in ${timeZone}.`} />
          <div className="px-5 py-4">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-tip="clock-in" className={buttonPrimary} disabled={clocking} onClick={() => void clock("check-in")}>Clock in</button>
              <button type="button" className={buttonSecondary} disabled={clocking} onClick={() => void clock("check-out")}>Clock out</button>
            </div>
            {clockError && <p role="alert" className="mt-3 text-sm text-danger">{clockError}</p>}
            {clockMessage && <p role="status" className="mt-3 text-sm text-[var(--ok)]">{clockMessage}</p>}
          </div>
        </Card>
        <Card flush className="flex-1">
          <CardHeader title="Report your hours" note="One entry for each day. You can change past days." />
          <form onSubmit={save} className="space-y-4 px-5 py-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Date">
                <input className="field" type="date" value={day} onChange={(event) => setDay(event.target.value)} required />
              </Field>
              <Field label="Hours">
                <input className="field" type="number" min="0" max="24" step="0.01" placeholder="e.g. 7.5" value={hours} onChange={(event) => setHours(event.target.value)} required />
              </Field>
            </div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {message && <p role="status" className="text-sm text-[var(--ok)]">{message}</p>}
            <button data-tip="hours-save" className={`${buttonPrimary} w-full`} disabled={saving}><BusyLabel busy={saving} label="Saving">Save hours</BusyLabel></button>
          </form>
        </Card>
      </div>

      <Card flush>
        <CardHeader title="Your hours" />
        {loadError && <p role="alert" className="px-5 py-4 text-sm text-danger">{loadError}</p>}
        {loading && <p className="px-5 py-4 text-sm text-muted">Loading…</p>}
        {!loading && !loadError && entries.length === 0 && <p className="px-5 py-4 text-sm text-muted">You have not reported any hours yet.</p>}
        <ul className="divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.day} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
              <span className="font-medium">{formatCalendarDate(entry.day, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
              <span className="flex items-center gap-4">
                {entry.hours} h
                <button type="button" className={buttonSmall} onClick={() => { setDay(entry.day); setHours(String(entry.hours)); setMessage(""); }}>Edit</button>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
