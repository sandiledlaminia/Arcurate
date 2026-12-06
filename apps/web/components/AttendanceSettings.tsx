"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseAttendanceSchedule, type AttendanceSchedule } from "@/lib/attendance-summary";
import { Field } from "@/components/ui";
import { SettingsBlock, useSettingsSave } from "@/components/SettingsSave";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const initial: AttendanceSchedule = { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8 };

export default function AttendanceSettings({ tenantId, uid, sub = false }: { tenantId: string; uid: string; sub?: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "attendance"), (snapshot) => {
    try {
      setDraft(parseAttendanceSchedule(snapshot.exists() ? snapshot.data() : null) ?? initial);
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not read the schedule.");
    }
    setLoaded(true);
  }, (err) => { setLoadError(err.message); setLoaded(true); }), [tenantId]);

  async function save() {
    const schedule = parseAttendanceSchedule(draft);
    if (!schedule) throw new Error("Enter an attendance schedule.");
    await setDoc(doc(db, "tenants", tenantId, "settings", "attendance"), {
      ...schedule, updatedBy: uid, updatedAt: serverTimestamp(),
    });
    setDirty(false);
  }
  useSettingsSave("Attendance schedule", loaded ? save : null, dirty);
  const edit = (next: AttendanceSchedule) => { setDraft(next); setDirty(true); };

  return (
    <SettingsBlock sub={sub} title="Attendance schedule" description="Company-wide schedule in Africa/Johannesburg time. Overtime is clocked time above the daily hours threshold; breaks are not deducted.">
      {!loaded ? <p className="text-sm">Loading schedule…</p> : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Workday start"><input type="time" required className="field" value={draft.startTime} onChange={(event) => edit({ ...draft, startTime: event.target.value })} /></Field>
            <Field label="Daily hours before overtime"><input type="number" min="0.01" max="24" step="0.01" required className="field" value={draft.dailyHours} onChange={(event) => edit({ ...draft, dailyHours: Number(event.target.value) })} /></Field>
          </div>
          <fieldset>
            <legend className="field-label">Working days</legend>
            <div className="flex flex-wrap gap-3">
              {days.map((day, index) => <label key={day} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={draft.workdays.includes(index)} onChange={(event) => edit({ ...draft, workdays: event.target.checked ? [...draft.workdays, index] : draft.workdays.filter((value) => value !== index) })} />{day}</label>)}
            </div>
          </fieldset>
          {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
        </div>
      )}
    </SettingsBlock>
  );
}
