"use client";

import { useState } from "react";
import BusyLabel from "@/components/BusyLabel";
import type { Employee } from "@/domain/employees/employee";
import { formatCalendarDate } from "@/lib/calendar";
import { Field, buttonPrimary, buttonSecondary } from "@/components/ui";

type Change = { status?: "active" | "inactive"; leavingDate?: string | null };

// Records someone's last working day, or brings them back.
export default function LeavingControls({ employee, saving, onSave }: {
  employee: Employee;
  saving: boolean;
  onSave: (change: Change) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(employee.leavingDate ?? "");
  const [endNow, setEndNow] = useState(false);

  if (employee.status === "inactive") {
    return (
      <>
        {employee.leavingDate && <p className="text-sm text-muted">Last working day: {formatCalendarDate(employee.leavingDate)}</p>}
        <button type="button" className={buttonSecondary} disabled={saving} onClick={() => void onSave({ status: "active" })}>
          Activate
        </button>
      </>
    );
  }

  if (!open) {
    return (
      <>
        {employee.leavingDate && <p className="text-sm">Leaving after {formatCalendarDate(employee.leavingDate)}</p>}
        <button type="button" className={buttonSecondary} disabled={saving} onClick={() => setOpen(true)}>
          {employee.leavingDate ? "Change leaving date" : "Employee is leaving"}
        </button>
        {employee.leavingDate && (
          <button type="button" className={buttonSecondary} disabled={saving} onClick={() => void onSave({ leavingDate: null })}>
            They are staying
          </button>
        )}
      </>
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (await onSave({ leavingDate: day, ...(endNow ? { status: "inactive" as const } : {}) })) setOpen(false);
  }

  return (
    <form onSubmit={save} className="space-y-3 border-t border-line pt-4">
      <Field label="Last working day" hint="They get a payslip for this month, and none after it. Portal access ends the next day.">
        <input className="field" type="date" min={employee.startDate} value={day} onChange={(event) => setDay(event.target.value)} required />
      </Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={endNow} onChange={(event) => setEndNow(event.target.checked)} />
        End portal access now
      </label>
      <div className="flex gap-2">
        <button className={buttonPrimary} disabled={saving}><BusyLabel busy={saving} label="Saving">Save</BusyLabel></button>
        <button type="button" className={buttonSecondary} disabled={saving} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
