"use client";

import { useEffect, useState, type FormEvent } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseAttendanceSchedule, type AttendanceSchedule } from "@/lib/attendance-summary";
import { Card, Field, buttonPrimary } from "@/components/ui";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const initial: AttendanceSchedule = { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8 };

export default function AttendanceSettings({ tenantId, uid }: { tenantId: string; uid: string }) {
  const [draft, setDraft] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "attendance"), (snapshot) => {
    try {
      setDraft(parseAttendanceSchedule(snapshot.exists() ? snapshot.data() : null) ?? initial);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the schedule.");
    }
    setLoaded(true);
  }, (err) => { setError(err.message); setLoaded(true); }), [tenantId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const schedule = parseAttendanceSchedule(draft);
      if (!schedule) throw new Error("Enter an attendance schedule.");
      await setDoc(doc(db, "tenants", tenantId, "settings", "attendance"), {
        ...schedule, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setMessage("Attendance schedule saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the schedule.");
    } finally { setSaving(false); }
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Attendance schedule</h2>
      <p className="mt-1 text-sm text-muted">Company-wide schedule in Africa/Johannesburg time. Overtime is clocked time above the daily hours threshold; breaks are not deducted.</p>
      {!loaded ? <p className="mt-4 text-sm">Loading schedule…</p> : (
        <form onSubmit={save} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Workday start"><input type="time" required className="field" value={draft.startTime} onChange={(event) => setDraft({ ...draft, startTime: event.target.value })} /></Field>
            <Field label="Daily hours before overtime"><input type="number" min="0.01" max="24" step="0.01" required className="field" value={draft.dailyHours} onChange={(event) => setDraft({ ...draft, dailyHours: Number(event.target.value) })} /></Field>
          </div>
          <fieldset>
            <legend className="field-label">Working days</legend>
            <div className="flex flex-wrap gap-3">
              {days.map((day, index) => <label key={day} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={draft.workdays.includes(index)} onChange={(event) => setDraft({ ...draft, workdays: event.target.checked ? [...draft.workdays, index] : draft.workdays.filter((value) => value !== index) })} />{day}</label>)}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {message && <p role="status" className="text-sm">{message}</p>}
          <button className={buttonPrimary} disabled={saving}>{saving ? "Saving…" : "Save schedule"}</button>
        </form>
      )}
    </Card>
  );
}
