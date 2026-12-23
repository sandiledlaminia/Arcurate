"use client";

import type { AttendanceSettings as Schedule } from "@/domain/companies/settings";
import { useMe, useSettingsForm } from "@/hooks/useApi";
import { Card, Field, buttonPrimary } from "@/components/ui";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const initial: Schedule = { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8 };

export default function AttendanceSettings() {
  const timeZone = useMe().data?.company.timeZone ?? "UTC";
  const form = useSettingsForm<Schedule | null>("/settings/attendance", {
    saved: "Attendance schedule saved.",
    loadFailed: "Could not read the schedule.",
    saveFailed: "Could not save the schedule.",
  });
  const draft = form.value ?? initial; // null means none has been saved yet
  const setDraft = form.edit;

  return (
    <Card>
      <h2 className="text-lg font-semibold">Attendance schedule</h2>
      <p className="mt-1 text-sm text-muted">Company-wide schedule in {timeZone} time. Overtime is clocked time above the daily hours threshold; breaks are not deducted.</p>
      {form.loading ? <p className="mt-4 text-sm">Loading schedule…</p> : form.loadError ? <p role="alert" className="mt-4 text-sm text-danger">{form.loadError}</p> : (
        <form onSubmit={(event) => form.save(event, draft)} className="mt-4 space-y-4">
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
          {form.error && <p role="alert" className="text-sm text-danger">{form.error}</p>}
          {form.message && <p role="status" className="text-sm">{form.message}</p>}
          <button className={buttonPrimary} disabled={form.saving}>{form.saving ? "Saving…" : "Save schedule"}</button>
        </form>
      )}
    </Card>
  );
}
