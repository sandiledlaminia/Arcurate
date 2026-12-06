"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { useEmployeePortal } from "@/components/EmployeePortalLayout";
import { Card, Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import { auth, db } from "@/lib/firebase";
import { useEntitlements } from "@/hooks/useTenantEntitlements";
import { parseTimesheetHours } from "@/lib/timesheet";
import { clockSelfService } from "@/lib/clock";
import { submittedDays } from "@/lib/timesheet-calendar";
import TimesheetCalendar from "@/components/TimesheetCalendar";

type Timesheet = { id: string; day: string; hours: number };

export default function EmployeeAttendancePage() {
  const { uid, tenantId, employeeId, employeeName } = useEmployeePortal();
  const { features } = useEntitlements();
  const timesheetsEnabled = features.has("timesheets");
  const [day, setDay] = useState("");
  const [hours, setHours] = useState("");
  const [entries, setEntries] = useState<Timesheet[]>([]);
  const submitted = useMemo(() => submittedDays(entries), [entries]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clocking, setClocking] = useState(false);
  const [clockMessage, setClockMessage] = useState("");
  const [clockError, setClockError] = useState("");

  useEffect(() => {
    if (!timesheetsEnabled) return;
    return onSnapshot(
    query(collection(db, "tenants", tenantId, "timesheets"), where("employeeId", "==", employeeId)),
    (snapshot) => {
      setEntries(snapshot.docs.map((entry) => ({
        id: entry.id,
        day: entry.data().day,
        hours: entry.data().hours,
      })).sort((a, b) => b.day.localeCompare(a.day)));
      setLoadError("");
      setLoading(false);
    },
    (err) => {
      setLoadError(`Could not load timesheets: ${err.message}`);
      setLoading(false);
    }
  );
  }, [tenantId, employeeId, timesheetsEnabled]);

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
      await setDoc(doc(db, "tenants", tenantId, "timesheets", `${employeeId}__${day}`), {
        employeeId, day, hours: parsedHours, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setMessage("Timesheet saved. Saving the same date again updates it.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your timesheet.");
    } finally {
      setSaving(false);
    }
  }

  async function clock(action: "check-in" | "check-out") {
    setClockMessage("");
    setClockError("");
    setClocking(true);
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) throw new Error("Your session has expired. Sign in again.");
      const result = await clockSelfService(db, { tenantId, employeeId, employeeName, uid, action });
      setClockMessage(`${action === "check-in" ? "Checked in" : "Checked out"} for ${result.day}. This is unverified and subject to review.`);
    } catch (err) {
      setClockError(err instanceof Error ? err.message : "Could not mark attendance.");
    } finally {
      setClocking(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      {features.has("attendance") && <Card>
        <h2 className="mb-2 text-lg font-semibold">Clock in or out</h2>
        <p className="mb-4 text-sm text-muted">Attendance is unverified and subject to HR review. Days use Africa/Johannesburg time.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonPrimary} disabled={clocking} onClick={() => void clock("check-in")}>Clock in</button>
          <button type="button" className={buttonSecondary} disabled={clocking} onClick={() => void clock("check-out")}>Clock out</button>
        </div>
        {clockError && <p role="alert" className="mt-3 text-sm text-danger">{clockError}</p>}
        {clockMessage && <p role="status" className="mt-3 text-sm">{clockMessage}</p>}
      </Card>}
      {timesheetsEnabled && <><Card>
        <h2 className="mb-4 text-lg font-semibold">Timesheet calendar</h2>
        <TimesheetCalendar submitted={submitted} selected={day} onSelect={(next) => {
          setDay(next);
          const existing = entries.find((entry) => entry.day === next);
          setHours(existing ? String(existing.hours) : "");
          setMessage("");
        }} />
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
            <li key={entry.id} className="flex items-center justify-between gap-4 py-3">
              <span>{entry.day} · {entry.hours} hours</span>
              <button type="button" className={buttonSecondary} onClick={() => { setDay(entry.day); setHours(String(entry.hours)); setMessage(""); }}>Edit</button>
            </li>
          ))}
        </ul>
      </Card></>}
    </div>
  );
}
