"use client";

import type { Appearance } from "@/domain/companies/settings";
import { useSettingsForm } from "@/hooks/useApi";
import { Card, buttonPrimary } from "@/components/ui";
import AppearanceFields from "@/components/AppearanceFields";

export default function AppearanceSettings() {
  const form = useSettingsForm<Appearance>("/settings/appearance", {
    saved: "Company appearance saved.",
    loadFailed: "Could not read company appearance.",
    saveFailed: "Could not save company appearance.",
  });
  const { value } = form;

  return (
    <Card>
      <h2 className="text-lg font-semibold">Company appearance</h2>
      <p className="mt-1 text-sm text-muted">Choose the colors and corners for everyone in the admin and employee web portals.</p>
      {value ? (
        <form onSubmit={(event) => form.save(event, value)} className="mt-4 space-y-4">
          <AppearanceFields value={value} onChange={form.edit} />
          {form.message && <p role="status" className="text-sm">{form.message}</p>}
          <button className={buttonPrimary} disabled={form.saving}>{form.saving ? "Saving..." : "Save appearance"}</button>
        </form>
      ) : form.loadError ? (
        <p role="alert" className="mt-4 text-sm text-danger">{form.loadError}</p>
      ) : (
        <p className="mt-4 text-sm">Loading appearance...</p>
      )}
      {form.error && <p role="alert" className="mt-4 text-sm text-danger">{form.error}</p>}
    </Card>
  );
}
