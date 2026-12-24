import type { ReactNode } from "react";
import type { SettingsForm } from "@/hooks/useApi";

// One row on a settings tab: what it is on the left, the fields on the right.
// On a phone the two parts stack.
export function SettingsGroup({ title, description, children }: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-4 border-t border-line p-5 first:border-t-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <div className="mt-1 text-sm text-muted">{description}</div>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

// Shows the fields once the settings have loaded, or why they could not be.
export function Loaded<D>({ form, children }: { form: SettingsForm<D>; children: (value: D) => ReactNode }) {
  if (form.loadError) return <p role="alert" className="text-sm text-danger">{form.loadError}</p>;
  if (form.value === undefined) return <p role="status" className="text-sm text-muted">Loading…</p>;
  return children(form.value);
}

export function CheckRow({ label, hint, checked, onChange }: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}
