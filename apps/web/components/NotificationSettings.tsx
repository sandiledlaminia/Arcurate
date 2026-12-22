"use client";

import type { NotificationSettings as Settings } from "@/domain/companies/settings";
import { useSettingsForm } from "@/hooks/useApi";
import { Card, buttonPrimary } from "@/components/ui";

export default function NotificationSettings() {
  const form = useSettingsForm<Settings>("/settings/notifications", {
    saved: "Notification settings saved.",
    loadFailed: "Could not read notification settings.",
    saveFailed: "Could not save notification settings.",
  });
  const { value } = form;

  return <Card>
    <h2 className="text-lg font-semibold">Leave notifications</h2>
    <p className="mt-1 text-sm text-muted">Show leave request notifications in the HR and owner dashboard. Email delivery is not available yet.</p>
    {value ? <form onSubmit={(event) => form.save(event, value)} className="mt-4 space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.inAppLeaveRequests} onChange={(event) => form.edit({ inAppLeaveRequests: event.target.checked })} />In-app leave notifications</label>
      {form.error && <p role="alert" className="text-sm text-danger">{form.error}</p>}
      {form.message && <p role="status" className="text-sm">{form.message}</p>}
      <button className={buttonPrimary} disabled={form.saving}>{form.saving ? "Saving…" : "Save notifications"}</button>
    </form> : form.loadError ? <p role="alert" className="mt-4 text-sm text-danger">{form.loadError}</p> : <p className="mt-4 text-sm">Loading notifications…</p>}
  </Card>;
}
