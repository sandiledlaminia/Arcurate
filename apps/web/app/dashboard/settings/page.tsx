"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { Card, Field, buttonPrimary } from "@/components/ui";

import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import AttendanceSettings from "@/components/AttendanceSettings";
import NotificationSettings from "@/components/NotificationSettings";
import LeaveTypesSettings from "@/components/LeaveTypesSettings";
import AppearanceSettings from "@/components/AppearanceSettings";
import { useSession } from "@/components/Providers";
import ThemeToggle from "@/components/ThemeToggle";
import type { CompanyProfile } from "@/domain/companies/company";
import type { CalendarSettings } from "@/domain/companies/settings";
import {
  serializePayrollSettings,
  validatePayrollSettings,
  type PayrollSettings,
} from "@/domain/payroll/settings";
import {
  useApiQuery,
  useMe,
  useRefreshApiData,
  useSetApiData,
  useSettingsForm,
} from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { SADC_COUNTRIES } from "@/lib/holidays";

type SavedProfile = CompanyProfile & { id: string; logoUrl: string | null };

type PayrollDraft = {
  firstBracketLimit: string;
  firstBracketRate: string;
  secondBracketLimit: string;
  secondBracketRate: string;
  thirdBracketLimit: string;
  thirdBracketRate: string;
  topBracketRate: string;
  annualRebate: string;
  employeeContributionRate: string;
  employeeContributionCeiling: string;
  employerContributionRate: string;
  employerContributionCeiling: string;
  contributionBase: "basic" | "gross";
  contributionReducesTaxable: boolean;
};

function settingsToDraft(settings: PayrollSettings): PayrollDraft {
  const [first, second, third, top] = settings.paye.brackets;
  if (!first || !second || !third || !top || first.upTo === null || second.upTo === null || third.upTo === null) {
    throw new Error("The saved tax table does not have the expected four bands.");
  }
  const money = (cents: number | null) =>
    cents === null ? "" : (cents / 100).toFixed(2);
  const rate = (value: number) => String(value * 100);

  return {
    firstBracketLimit: money(first.upTo),
    firstBracketRate: rate(first.rate),
    secondBracketLimit: money(second.upTo),
    secondBracketRate: rate(second.rate),
    thirdBracketLimit: money(third.upTo),
    thirdBracketRate: rate(third.rate),
    topBracketRate: rate(top.rate),
    annualRebate: money(settings.paye.annualRebateCents),
    employeeContributionRate: rate(settings.employeeContribution.rate),
    employeeContributionCeiling: money(
      settings.employeeContribution.monthlyCeilingCents
    ),
    employerContributionRate: rate(settings.employerContribution.rate),
    employerContributionCeiling: money(
      settings.employerContribution.monthlyCeilingCents
    ),
    contributionBase: settings.contributionBase,
    contributionReducesTaxable: settings.contributionReducesTaxable,
  };
}

function parseMoney(value: string, label: string, allowBlank = false) {
  if (allowBlank && value.trim() === "") return null;
  const amount = Number(value);
  if (!value.trim() || !Number.isFinite(amount) || amount < 0) {
    throw new Error(`${label} must be a non-negative amount.`);
  }
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents)) {
    throw new Error(`${label} is too large.`);
  }
  return cents;
}

function parsePercent(value: string, label: string) {
  const percent = Number(value);
  if (!value.trim() || !Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error(`${label} must be between 0% and 100%.`);
  }
  return percent / 100;
}

function draftToSettings(draft: PayrollDraft): PayrollSettings {
  const firstLimit = parseMoney(draft.firstBracketLimit, "First tax band limit");
  const secondLimit = parseMoney(draft.secondBracketLimit, "Second tax band limit");
  const thirdLimit = parseMoney(draft.thirdBracketLimit, "Third tax band limit");
  const annualRebate = parseMoney(draft.annualRebate, "Annual rebate");

  if (firstLimit === null || secondLimit === null || thirdLimit === null || annualRebate === null) {
    throw new Error("Enter values for all three tax band limits and the annual rebate.");
  }

  const settings: PayrollSettings = {
    paye: {
      brackets: [
        {
          upTo: firstLimit,
          rate: parsePercent(draft.firstBracketRate, "First tax rate"),
        },
        {
          upTo: secondLimit,
          rate: parsePercent(draft.secondBracketRate, "Second tax rate"),
        },
        {
          upTo: thirdLimit,
          rate: parsePercent(draft.thirdBracketRate, "Third tax rate"),
        },
        {
          upTo: null,
          rate: parsePercent(draft.topBracketRate, "Top tax rate"),
        },
      ],
      annualRebateCents: annualRebate,
    },
    employeeContribution: {
      rate: parsePercent(
        draft.employeeContributionRate,
        "Employee contribution rate"
      ),
      monthlyCeilingCents: parseMoney(
        draft.employeeContributionCeiling,
        "Employee contribution ceiling",
        true
      ),
    },
    employerContribution: {
      rate: parsePercent(
        draft.employerContributionRate,
        "Employer contribution rate"
      ),
      monthlyCeilingCents: parseMoney(
        draft.employerContributionCeiling,
        "Employer contribution ceiling",
        true
      ),
    },
    contributionBase: draft.contributionBase,
    contributionReducesTaxable: draft.contributionReducesTaxable,
  };

  const error = validatePayrollSettings(settings);
  if (error) throw new Error(error);
  return settings;
}

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      {children}
    </Card>
  );
}

function SaveButton({ saving, label = "Save changes" }: { saving: boolean; label?: string }) {
  return (
    <button type="submit" className={buttonPrimary} disabled={saving}>
      {saving ? (
        <SegmentedLoadingIndicator label="Saving settings" segmentSize={3} />
      ) : (
        label
      )}
    </button>
  );
}

export default function SettingsPage() {
  const { email } = useSession();
  const { data: me } = useMe();
  const role = me?.role ?? "";
  const refreshApiData = useRefreshApiData();
  const setApiData = useSetApiData();

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  const profileForm = useSettingsForm<SavedProfile>("/company", {
    saved: "Company profile saved.",
    loadFailed: "Could not load the company profile.",
    saveFailed: "Could not save the company profile.",
    send: sendProfile,
  });
  const profile = profileForm.value;

  async function sendProfile(value: SavedProfile) {
    if (logoFile) {
      if (logoFile.size > 2 * 1024 * 1024) {
        throw new Error("The company logo must be 2 MB or smaller.");
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(logoFile.type)) {
        throw new Error("Upload a JPG, PNG, or WebP company logo.");
      }
      // File storage moves to the new system in phase 5.
      throw new Error(
        "The company logo could not be uploaded, so the profile was not saved. Logo uploads are not available yet. Remove the logo file to save the other details."
      );
    }
    const saved = await api<SavedProfile>("/company", "PATCH", {
      name: value.name,
      contactEmail: value.contactEmail,
      contactPhone: value.contactPhone,
      address: value.address,
    });
    void refreshApiData("/me"); // the sidebar shows the company name
    return saved;
  }

  const calendarForm = useSettingsForm<CalendarSettings>("/settings/calendar", {
    saved: "Calendar preferences saved and applied to the calendar and agenda.",
    loadFailed: "Could not read the calendar settings.",
    saveFailed: "Could not save calendar settings.",
  });
  const calendarPreferences = calendarForm.value;

  // The payroll form holds typed text, which is turned into rates when saving.
  const payroll = useApiQuery<{ settings: PayrollSettings | null }>("/settings/payroll");
  const [payrollEdits, setPayrollEdits] = useState<PayrollDraft | null>(null);
  const [payrollSaving, setPayrollSaving] = useState(false);
  const [payrollError, setPayrollError] = useState("");
  const [payrollMessage, setPayrollMessage] = useState("");
  const payrollDraft =
    payrollEdits ?? (payroll.data?.settings ? settingsToDraft(payroll.data.settings) : null);
  const payrollUnavailable = payroll.data?.settings === null;

  async function savePayroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payrollDraft || payrollSaving) return;
    setPayrollSaving(true);
    setPayrollError("");
    setPayrollMessage("");
    try {
      const settings = serializePayrollSettings(draftToSettings(payrollDraft));
      setApiData(
        "/settings/payroll",
        await api<{ settings: PayrollSettings }>("/settings/payroll", "PUT", settings)
      );
      setPayrollEdits(null);
      setPayrollMessage(
        "Payroll assumptions saved. They will be used for future previews and new payroll runs."
      );
    } catch (error) {
      setPayrollError(errorMessage(error, "Could not save payroll settings."));
    } finally {
      setPayrollSaving(false);
    }
  }

  function updatePayrollDraft<K extends keyof PayrollDraft>(
    key: K,
    value: PayrollDraft[K]
  ) {
    if (payrollDraft) setPayrollEdits({ ...payrollDraft, [key]: value });
    setPayrollMessage("");
  }

  const canEditProfile = role === "owner";
  const canEditPayroll = role === "owner" || role === "payroll" || role === "hr";
  const canEditCalendar = ["owner", "hr", "payroll"].includes(role);

  return (
    <main className="max-w-5xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
          Company workspace
        </p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">
          Workspace settings
        </h2>
        <p className="mt-1 text-sm text-muted">
          Configure company details, payroll assumptions, calendar behavior,
          company appearance, and your personal theme.
        </p>
      </div>

      {(role === "owner" || role === "hr") && <AppearanceSettings />}
      {(role === "owner" || role === "hr") && <AttendanceSettings />}
      {(role === "owner" || role === "hr") && <NotificationSettings />}
      {(role === "owner" || role === "hr") && <LeaveTypesSettings />}
      <SettingsSection
        title="Company profile"
        description="The company name appears in the workspace and on payslip documents. Contact details are saved with the company profile."
      >
        {profileForm.loading ? (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading company profile" segmentSize={6} />
          </div>
        ) : profileForm.loadError ? (
          <p role="alert" className="text-sm text-danger">
            {profileForm.loadError}
          </p>
        ) : canEditProfile && profile ? (
          <form onSubmit={(event) => profileForm.save(event, profile)} className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="ui-panel flex h-24 w-32 items-center justify-center overflow-hidden border border-line bg-[var(--surface)]">
                {logoPreview || profile.logoUrl ? (
                  <Image
                    src={logoPreview || profile.logoUrl!}
                    alt="Company logo preview"
                    width={128}
                    height={96}
                    unoptimized
                    className="h-full w-full object-contain p-2"
                  />
                ) : (
                  <span className="text-xs text-muted">No logo</span>
                )}
              </div>
              <Field label="Company logo">
                <input
                  className="field"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setLogoFile(file);
                    setLogoPreview(file ? URL.createObjectURL(file) : "");
                  }}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company name">
                <input
                  className="field"
                  value={profile.name}
                  onChange={(event) =>
                    profileForm.edit({ ...profile, name: event.target.value })
                  }
                  maxLength={120}
                  required
                />
              </Field>
              <Field label="Contact email">
                <input
                  className="field"
                  type="email"
                  value={profile.contactEmail}
                  onChange={(event) =>
                    profileForm.edit({ ...profile, contactEmail: event.target.value })
                  }
                  maxLength={254}
                />
              </Field>
              <Field label="Contact phone">
                <input
                  className="field"
                  type="tel"
                  value={profile.contactPhone}
                  onChange={(event) =>
                    profileForm.edit({ ...profile, contactPhone: event.target.value })
                  }
                  maxLength={40}
                />
              </Field>
              <Field label="Company address">
                <textarea
                  className="field min-h-11"
                  value={profile.address}
                  onChange={(event) =>
                    profileForm.edit({ ...profile, address: event.target.value })
                  }
                  maxLength={500}
                />
              </Field>
            </div>
            {profileForm.error && (
              <p role="alert" className="text-sm text-danger">
                {profileForm.error}
              </p>
            )}
            {profileForm.message && (
              <p role="status" className="text-sm text-[var(--ok)]">
                {profileForm.message}
              </p>
            )}
            <div className="flex justify-end">
              <SaveButton saving={profileForm.saving} />
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted">
            Company profile changes are restricted to the company owner.
          </p>
        )}
      </SettingsSection>

      <SettingsSection
        title="Payroll assumptions"
        description="These controls change the calculation inputs for future payroll previews and runs."
      >
        {!payrollUnavailable && (
          <div className="border border-line bg-page p-4 text-sm">
            <p className="font-semibold">PAYROLL ESTIMATES — VERIFY BEFORE REAL PAY</p>
            <p className="mt-1 text-muted">
              Defaults use the ERS published 2013/14 four-band table and ordinary rebate,
              and the 2026 ENPF ceiling. Legacy example settings are replaced by
              these defaults; save this form to retain changes. The contribution
              base, eligibility, non-cash benefits, other reliefs and rates for the
              pay period must be verified with ERS and ENPF. Rates are not
              effective-dated. This is not a complete payroll system.
              Finalized payroll remains unchanged.
            </p>
            <p className="mt-2">
              <a className="underline" href="https://www.ers.org.sz/IncomeTax/Paye" target="_blank" rel="noreferrer">ERS PAYE guide</a>
              {" · "}
              <a className="underline" href="https://www.ers.org.sz/Calculator" target="_blank" rel="noreferrer">ERS calculator</a>
              {" · "}
              <a className="underline" href="https://enpf.co.sz/" target="_blank" rel="noreferrer">ENPF notice</a>
            </p>
          </div>
        )}
        {payroll.isPending ? (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading payroll settings" segmentSize={6} />
          </div>
        ) : !payroll.data ? (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(payroll.error, "Could not read the payroll settings.")}
          </p>
        ) : payrollUnavailable ? (
          <p className="text-sm text-muted">
            Payroll is not available for your company&apos;s country yet.
          </p>
        ) : canEditPayroll && payrollDraft ? (
          <form onSubmit={savePayroll} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Tax band 1 limit (E/year)">
                <input
                  className="field"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payrollDraft.firstBracketLimit}
                  onChange={(event) =>
                    updatePayrollDraft("firstBracketLimit", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Tax band 1 rate (%)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={payrollDraft.firstBracketRate}
                  onChange={(event) =>
                    updatePayrollDraft("firstBracketRate", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Tax band 2 limit (E/year)">
                <input
                  className="field"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payrollDraft.secondBracketLimit}
                  onChange={(event) =>
                    updatePayrollDraft("secondBracketLimit", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Tax band 2 rate (%)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={payrollDraft.secondBracketRate}
                  onChange={(event) =>
                    updatePayrollDraft("secondBracketRate", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Tax band 3 limit (E/year)">
                <input
                  className="field"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payrollDraft.thirdBracketLimit}
                  onChange={(event) =>
                    updatePayrollDraft("thirdBracketLimit", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Tax band 3 rate (%)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={payrollDraft.thirdBracketRate}
                  onChange={(event) =>
                    updatePayrollDraft("thirdBracketRate", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Top tax rate (%)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={payrollDraft.topBracketRate}
                  onChange={(event) =>
                    updatePayrollDraft("topBracketRate", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Annual tax rebate (E)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={payrollDraft.annualRebate}
                  onChange={(event) =>
                    updatePayrollDraft("annualRebate", event.target.value)
                  }
                  required
                />
              </Field>
              <Field label="Employee contribution rate (%)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={payrollDraft.employeeContributionRate}
                  onChange={(event) =>
                    updatePayrollDraft(
                      "employeeContributionRate",
                      event.target.value
                    )
                  }
                  required
                />
              </Field>
              <Field
                label="Employee monthly ceiling (E)"
                hint="Maximum monthly wage subject to the rate, not the contribution amount. 2026: E4,300. Leave blank for no ceiling."
              >
                <input
                  className="field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={payrollDraft.employeeContributionCeiling}
                  onChange={(event) =>
                    updatePayrollDraft(
                      "employeeContributionCeiling",
                      event.target.value
                    )
                  }
                />
              </Field>
              <Field label="Employer contribution rate (%)">
                <input
                  className="field"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={payrollDraft.employerContributionRate}
                  onChange={(event) =>
                    updatePayrollDraft(
                      "employerContributionRate",
                      event.target.value
                    )
                  }
                  required
                />
              </Field>
              <Field
                label="Employer monthly ceiling (E)"
                hint="Maximum monthly wage subject to the rate, not the contribution amount. 2026: E4,300. Leave blank for no ceiling."
              >
                <input
                  className="field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={payrollDraft.employerContributionCeiling}
                  onChange={(event) =>
                    updatePayrollDraft(
                      "employerContributionCeiling",
                      event.target.value
                    )
                  }
                />
              </Field>
              <Field label="Contribution calculated on">
                <select
                  className="field"
                  value={payrollDraft.contributionBase}
                  onChange={(event) =>
                    updatePayrollDraft(
                      "contributionBase",
                      event.target.value as PayrollDraft["contributionBase"]
                    )
                  }
                >
                  <option value="basic">Basic salary</option>
                  <option value="gross">Gross pay</option>
                </select>
              </Field>
              <label className="flex items-start gap-3 border border-line p-3 text-sm sm:col-span-2 lg:col-span-3">
                <input
                  type="checkbox"
                  checked={payrollDraft.contributionReducesTaxable}
                  onChange={(event) =>
                    updatePayrollDraft(
                      "contributionReducesTaxable",
                      event.target.checked
                    )
                  }
                  className="mt-1"
                />
                <span>
                  Deduct employee ENPF from taxable pay
                  <span className="mt-1 block text-xs text-muted">
                    On follows the ERS PAYE guide. Off matches the online
                    calculator&apos;s observed treatment; the calculator displays
                    E215 ENPF but does not subtract it from taxable pay. Confirm
                    the appropriate treatment with ERS.
                  </span>
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-muted">
                Pay frequency: monthly · Currency: Emalangeni (E), stored in cents
              </p>
              <SaveButton saving={payrollSaving} />
            </div>
            {payrollError && (
              <p role="alert" className="text-sm text-danger">
                {payrollError}
              </p>
            )}
            {payrollMessage && (
              <p role="status" className="text-sm text-[var(--ok)]">
                {payrollMessage}
              </p>
            )}
          </form>
        ) : (
          <p className="text-sm text-muted">
            Payroll settings are restricted to the owner, payroll administrator
            or HR.
          </p>
        )}
      </SettingsSection>

      <SettingsSection
        title="Leave and calendar"
        description="These company-wide preferences affect the calendar grid and the monthly leave-day overview in both dashboards."
      >
        {calendarForm.loading ? (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading calendar preferences" segmentSize={6} />
          </div>
        ) : calendarForm.loadError ? (
          <p role="alert" className="text-sm text-danger">
            {calendarForm.loadError}
          </p>
        ) : canEditCalendar && calendarPreferences ? (
          <form onSubmit={(event) => calendarForm.save(event, calendarPreferences)} className="space-y-4">
            <Field label="Company country">
              <select className="field" value={calendarPreferences.countryCode} onChange={(event) => calendarForm.edit({ ...calendarPreferences, countryCode: event.target.value as CalendarSettings["countryCode"] })}>
                <option value="">Select a country</option>
                {SADC_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </Field>
            <Field label="First day of the week">
              <select
                className="field"
                value={calendarPreferences.weekStartsOn}
                onChange={(event) => {
                  const weekStartsOn = event.target.value === "0" ? 0 : 1;
                  calendarForm.edit({
                    ...calendarPreferences,
                    weekStartsOn,
                  });
                }}
              >
                <option value={1}>Monday</option>
                <option value={0}>Sunday</option>
              </select>
            </Field>
            <label className="flex items-start gap-3 border border-line p-3 text-sm">
              <input
                type="checkbox"
                checked={calendarPreferences.includeWeekendsInLeaveDayCount}
                onChange={(event) =>
                  calendarForm.edit({
                    ...calendarPreferences,
                    includeWeekendsInLeaveDayCount: event.target.checked,
                  })
                }
                className="mt-1"
              />
              <span>
                Include weekends in leave-day totals
                <span className="mt-1 block text-xs text-muted">
                  When off, the monthly overview counts Monday–Friday only. This
                  changes the overview count, not leave approvals or entitlements.
                </span>
              </span>
            </label>
            {calendarForm.error && (
              <p role="alert" className="text-sm text-danger">
                {calendarForm.error}
              </p>
            )}
            {calendarForm.message && (
              <p role="status" className="text-sm text-[var(--ok)]">
                {calendarForm.message}
              </p>
            )}
            <div className="flex justify-end">
              <SaveButton saving={calendarForm.saving} />
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted">
            Calendar preference changes are restricted to company administrators.
          </p>
        )}
      </SettingsSection>

      <SettingsSection
        title="Appearance"
        description="This preference is saved in this browser and does not change the theme for other company members."
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Color theme</p>
            <p className="mt-1 text-xs text-muted">Choose light or dark mode.</p>
          </div>
          <ThemeToggle />
        </div>
      </SettingsSection>

      <SettingsSection
        title="Account and available controls"
        description="Review the account currently managing this workspace."
      >
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Signed in as</dt>
            <dd className="mt-1 font-medium">{email || "Unknown account"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Company role</dt>
            <dd className="mt-1 font-medium capitalize">{role || "Unknown"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Workspace ID</dt>
            <dd className="mt-1 break-all font-mono text-xs">
              {me?.company.id || "Unavailable"}
            </dd>
          </div>
        </dl>
        <p className="border-t border-line pt-4 text-xs text-muted">
          Email notifications, team invitations, attendance, leave entitlements,
          alternate currencies, and non-monthly payroll schedules are not supported
          yet, so they are not exposed as settings.
        </p>
      </SettingsSection>
    </main>
  );
}
