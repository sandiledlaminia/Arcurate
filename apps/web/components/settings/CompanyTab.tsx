"use client";

import Image from "next/image";
import AppearanceFields from "@/components/AppearanceFields";
import { CheckRow, Loaded, SettingsGroup } from "@/components/settings/SettingsGroup";
import { Field, buttonSecondary } from "@/components/ui";
import type { CompanyProfile } from "@/domain/companies/company";
import type { Appearance, CalendarSettings } from "@/domain/companies/settings";
import type { SettingsForm } from "@/hooks/useApi";
import { useSession } from "@/components/Providers";
import { useTips } from "@/hooks/useTips";
import { SADC_COUNTRIES } from "@/lib/holidays";

export type SavedProfile = CompanyProfile & { id: string; logoUrl: string | null };

export default function CompanyTab({ profile, canEditProfile, logoPreview, onChooseLogo, calendar, appearance }: {
  profile: SettingsForm<SavedProfile>;
  canEditProfile: boolean;
  logoPreview: string;
  onChooseLogo: (file: File | null) => void;
  calendar: SettingsForm<CalendarSettings>;
  appearance: SettingsForm<Appearance> | null; // null when this person may not change it
}) {
  const tips = useTips(useSession().uid);
  return (
    <>
      <SettingsGroup
        title="Company details"
        description={canEditProfile ? "The name and logo appear in the app and on payslips." : "Only the company owner can change these."}
      >
        <Loaded form={profile}>
          {(value) => (
            <fieldset disabled={!canEditProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="ui-panel flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden border border-line bg-white">
                  {logoPreview || value.logoUrl ? (
                    <Image src={logoPreview || value.logoUrl!} alt="Company logo" width={96} height={64} unoptimized className="h-full w-full object-contain p-1.5" />
                  ) : (
                    <span className="text-xs text-zinc-500">No logo</span>
                  )}
                </div>
                {canEditProfile && (
                  <div>
                    <label className={`${buttonSecondary} cursor-pointer focus-within:outline focus-within:outline-2`}>
                      {value.logoUrl || logoPreview ? "Change logo" : "Add a logo"}
                      <input
                        type="file"
                        className="sr-only"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          onChooseLogo(event.target.files?.[0] ?? null);
                          event.target.value = ""; // so the same file can be chosen again
                        }}
                      />
                    </label>
                    <p className="mt-1 text-xs text-muted">PNG, JPG or WebP.</p>
                  </div>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Company name">
                  <input className="field" value={value.name} maxLength={120} required onChange={(event) => profile.edit({ ...value, name: event.target.value })} />
                </Field>
                <Field label="Contact email">
                  <input className="field" type="email" value={value.contactEmail} maxLength={254} onChange={(event) => profile.edit({ ...value, contactEmail: event.target.value })} />
                </Field>
                <Field label="Contact phone">
                  <input className="field" type="tel" value={value.contactPhone} maxLength={40} onChange={(event) => profile.edit({ ...value, contactPhone: event.target.value })} />
                </Field>
                <Field label="Address">
                  <textarea className="field min-h-11" rows={1} value={value.address} maxLength={500} onChange={(event) => profile.edit({ ...value, address: event.target.value })} />
                </Field>
              </div>
            </fieldset>
          )}
        </Loaded>
      </SettingsGroup>

      <SettingsGroup title="Country" description="Decides which public holidays appear in the calendar and attendance.">
        <Loaded form={calendar}>
          {(value) => (
            <select
              className="field sm:max-w-sm"
              aria-label="Country"
              value={value.countryCode}
              onChange={(event) => calendar.edit({ ...value, countryCode: event.target.value as CalendarSettings["countryCode"] })}
            >
              <option value="">No public holidays</option>
              {SADC_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          )}
        </Loaded>
      </SettingsGroup>

      {appearance && (
        <SettingsGroup title="Look" description="The colour and corners everyone in the company sees.">
          <Loaded form={appearance}>{(value) => <AppearanceFields value={value} onChange={appearance.edit} />}</Loaded>
        </SettingsGroup>
      )}

      <SettingsGroup title="Tips" description="Small guides that show you where to click. This only changes them for you, on this device.">
        <CheckRow
          label="Show tips"
          hint="Saved straight away. They follow what your role can do."
          checked={tips.on}
          onChange={tips.turn}
        />
        <button type="button" className={buttonSecondary} onClick={tips.startAgain}>Start all tips again</button>
      </SettingsGroup>
    </>
  );
}
