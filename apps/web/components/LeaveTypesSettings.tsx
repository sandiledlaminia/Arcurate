"use client";

import type { LeaveTypeSettings } from "@/domain/companies/settings";
import { useSettingsForm } from "@/hooks/useApi";
import { Card, buttonPrimary } from "@/components/ui";

export default function LeaveTypesSettings() {
  const form = useSettingsForm<LeaveTypeSettings>("/settings/leave-types", {
    saved: "Leave types saved. Existing requests are unchanged.",
    loadFailed: "Could not read leave settings.",
    saveFailed: "Could not save leave types.",
  });
  const { value } = form;

  return <Card>
    <h2 className="text-lg font-semibold">Leave types</h2>
    <p className="mt-1 text-sm text-muted">Choose which types employees may request. Annual leave remains enabled.</p>
    {value ? <form onSubmit={(event) => form.save(event, value)} className="mt-4 space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.sickEnabled} onChange={(event) => form.edit({ ...value, sickEnabled: event.target.checked })} />Sick leave</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.otherEnabled} onChange={(event) => form.edit({ ...value, otherEnabled: event.target.checked })} />Other leave</label>
      {form.error && <p role="alert" className="text-sm text-danger">{form.error}</p>}
      {form.message && <p role="status" className="text-sm">{form.message}</p>}
      <button className={buttonPrimary} disabled={form.saving}>{form.saving ? "Saving…" : "Save leave types"}</button>
    </form> : form.loadError ? <p role="alert" className="mt-4 text-sm text-danger">{form.loadError}</p> : <p className="mt-4 text-sm">Loading leave types…</p>}
  </Card>;
}
