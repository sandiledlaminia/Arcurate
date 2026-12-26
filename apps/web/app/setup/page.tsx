"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import BusyLabel from "@/components/BusyLabel";
import { DEFAULT_APPEARANCE, type Appearance } from "@/domain/companies/settings";
import { useMe } from "@/hooks/useApi";
import { api, ApiError, errorMessage } from "@/lib/api";
import { SADC_COUNTRIES } from "@/lib/holidays";
import AppearanceFields from "@/components/AppearanceFields";
import { useSession } from "@/components/Providers";
import ScreenLoading from "@/components/ScreenLoading";
import { Card, Field, buttonPrimary } from "@/components/ui";

export default function CompanySetupPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSession();
  const me = useMe();
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [country, setCountry] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const signedOut = session.ready && !session.uid;
  const redirect = signedOut
    ? "/login"
    : me.data?.role === "employee"
      ? "/portal"
      : me.data?.role === "owner" && me.data.company.status === "active"
        ? "/dashboard"
        : null;

  useEffect(() => {
    if (redirect) router.replace(redirect);
  }, [redirect, router]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await api("/company/setup", "POST", { ...appearance, countryCode: country });
    } catch (err) {
      // Already done, perhaps in another tab: carry on to the dashboard.
      if (!(err instanceof ApiError && err.code === "already_set_up")) {
        setSaveError(errorMessage(err, "Could not save company setup."));
        setSaving(false);
        return;
      }
    }
    // Reloading the company as "active" triggers the redirect above.
    await queryClient.invalidateQueries();
    setSaving(false);
  }

  if (redirect || (!me.data && !me.error)) return <ScreenLoading label="Loading company setup" />;

  const isOwner = me.data?.role === "owner";
  const error = !me.data
    ? errorMessage(me.error, "Could not load company setup.")
    : isOwner ? saveError : "Only the company owner can complete setup.";

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <Card>
        <h1 className="text-2xl font-semibold">Set up {me.data?.company.name || "your company"}</h1>
        <p className="mt-2 text-sm text-muted">Choose your company&apos;s look and country. You can change the look later in Settings.</p>
        {isOwner && (
          <form onSubmit={save} className="mt-6 space-y-6">
            <AppearanceFields value={appearance} onChange={setAppearance} />
            <Field label="Company country" hint="Sets your currency, time zone and public holidays. The currency cannot be changed later.">
              <select className="field" required value={country} onChange={(event) => setCountry(event.target.value)}>
                <option value="">Select a country</option>
                {SADC_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </Field>
            <button type="submit" className={buttonPrimary} disabled={saving}>
              <BusyLabel busy={saving} label="Saving">Finish setup</BusyLabel>
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      </Card>
    </main>
  );
}
