"use client";

import { useEntitlements } from "@/hooks/useTenantEntitlements";

import { Children, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Card, Field, buttonPrimary } from "@/components/ui";

import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import ScreenLoading from "@/components/ScreenLoading";
import AttendanceSettings from "@/components/AttendanceSettings";
import NotificationSettings from "@/components/NotificationSettings";
import LeaveTypesSettings from "@/components/LeaveTypesSettings";
import AppearanceSettings from "@/components/AppearanceSettings";
import {
  SettingsBlock,
  SettingsSaveContext,
  createSettingsRegistry,
  useSettingsSave,
} from "@/components/SettingsSave";
import { SADC_COUNTRIES } from "@/lib/holidays";
import ThemeToggle from "@/components/ThemeToggle";
import { auth, db, storage } from "@/lib/firebase";
import {
  DEFAULT_CALENDAR_PREFERENCES,
  parseCalendarPreferences,
  type CalendarPreferences,
} from "@/lib/calendar";
import {
  parsePayrollSettings,
  serializePayrollSettings,
  validatePayrollSettings,
  type PayrollSettings,
} from "@/lib/payroll/settings";

type CompanyProfile = {
  name: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  logoUrl: string;
};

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

const emptyProfile: CompanyProfile = {
  name: "",
  contactEmail: "",
  contactPhone: "",
  address: "",
  logoUrl: "",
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
  className = "",
}: {
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`h-full ${className}`}>
      <SettingsBlock title={title} description={description}>
        {children}
      </SettingsBlock>
    </Card>
  );
}

// One card holding several related sections, separated by evenly spaced dividers.
function SettingsGroup({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <Card className={`h-full space-y-6 ${className}`}>
      {Children.toArray(children).map((child, index) => (
        <div key={index} className={index === 0 ? "" : "border-t border-line pt-6"}>
          {child}
        </div>
      ))}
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
  const { features } = useEntitlements();
  const router = useRouter();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [profile, setProfile] = useState(emptyProfile);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");

  const [payrollDraft, setPayrollDraft] = useState<PayrollDraft | null>(null);
  const [payrollLoading, setPayrollLoading] = useState(true);
  const [payrollDirty, setPayrollDirty] = useState(false);
  const [payrollLoadError, setPayrollLoadError] = useState("");

  const [calendarPreferences, setCalendarPreferences] =
    useState<CalendarPreferences>(DEFAULT_CALENDAR_PREFERENCES);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarDirty, setCalendarDirty] = useState(false);
  const [calendarLoadError, setCalendarLoadError] = useState("");

  const [registry] = useState(createSettingsRegistry);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => {
    let active = true;
    let companyUnsubscribers: Array<() => void> = [];

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      companyUnsubscribers.forEach((unsubscribe) => unsubscribe());
      companyUnsubscribers = [];
      if (!user) {
        router.push("/login");
        return;
      }

      setEmail(user.email ?? "");
      void (async () => {
        try {
          const userSnapshot = await getDoc(doc(db, "users", user.uid));
          const currentTenantId = userSnapshot.data()?.tenantId;
          if (typeof currentTenantId !== "string") {
            throw new Error("No company is linked to this account.");
          }
          const memberSnapshot = await getDoc(
            doc(db, "tenants", currentTenantId, "members", user.uid)
          );
          if (!memberSnapshot.exists()) {
            throw new Error("Your account is not a member of this company.");
          }
          if (!active) return;

          const currentRole = String(memberSnapshot.data().role ?? "");
          setUid(user.uid);
          setTenantId(currentTenantId);
          setRole(currentRole);
          setPageError("");
          setPageLoading(false);

          const listeners: Array<() => void> = [
            onSnapshot(doc(db, "tenants", currentTenantId), (snapshot) => {
              if (!active) return;
              if (!snapshot.exists()) {
                setProfileLoadError("The company profile could not be found.");
                setProfileLoading(false);
                return;
              }
              const data = snapshot.data();
              setProfile({
                name: typeof data.name === "string" ? data.name : "",
                contactEmail:
                  typeof data.contactEmail === "string" ? data.contactEmail : "",
                contactPhone:
                  typeof data.contactPhone === "string" ? data.contactPhone : "",
                address: typeof data.address === "string" ? data.address : "",
                logoUrl: typeof data.logoUrl === "string" ? data.logoUrl : "",
              });
              setLogoPreview(
                typeof data.logoUrl === "string" ? data.logoUrl : ""
              );
              setProfileLoading(false);
              setProfileLoadError("");
            }, (error) => {
              if (!active) return;
              setProfileLoadError(error.message);
              setProfileLoading(false);
            }),
            onSnapshot(
              doc(db, "tenants", currentTenantId, "settings", "calendar"),
              (snapshot) => {
                if (!active) return;
                try {
                  setCalendarPreferences(
                    parseCalendarPreferences(
                      snapshot.exists() ? snapshot.data() : null
                    )
                  );
                  setCalendarLoadError("");
                } catch (error) {
                  setCalendarLoadError(
                    error instanceof Error
                      ? error.message
                      : "Could not read the calendar settings."
                  );
                }
                setCalendarLoading(false);
              },
              (error) => {
                if (!active) return;
                setCalendarLoadError(error.message);
                setCalendarLoading(false);
              }
            ),
          ];

          if (currentRole === "owner" || currentRole === "payroll" || currentRole === "hr") {
            listeners.push(onSnapshot(
              doc(db, "tenants", currentTenantId, "settings", "payroll"),
              (snapshot) => {
                if (!active) return;
                try {
                  const settings = parsePayrollSettings(
                    snapshot.exists() ? snapshot.data() : null
                  );
                  setPayrollDraft(settingsToDraft(settings));
                  setPayrollLoadError("");
                } catch (error) {
                  setPayrollDraft(null);
                  setPayrollLoadError(
                    error instanceof Error
                      ? error.message
                      : "Could not read the payroll settings."
                  );
                }
                setPayrollLoading(false);
              },
              (error) => {
                if (!active) return;
                setPayrollDraft(null);
                setPayrollLoadError(error.message);
                setPayrollLoading(false);
              }
            ));
          } else {
            setPayrollLoading(false);
          }
          companyUnsubscribers = listeners;
        } catch (error) {
          if (!active) return;
          setPageError(
            error instanceof Error ? error.message : "Could not load settings."
          );
          setPageLoading(false);
        }
      })();
    });

    return () => {
      active = false;
      unsubscribeAuth();
      companyUnsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [router]);

  async function saveProfile() {
    if (!tenantId) return;
    let logoUrl = profile.logoUrl;
    if (logoFile) {
      if (logoFile.size > 2 * 1024 * 1024) {
        throw new Error("The company logo must be 2 MB or smaller.");
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(logoFile.type)) {
        throw new Error("Upload a JPG, PNG, or WebP company logo.");
      }
      const logoRef = ref(storage, `tenants/${tenantId}/branding/logo`);
      await uploadBytes(logoRef, logoFile, { contentType: logoFile.type });
      logoUrl = await getDownloadURL(logoRef);
    }
    await updateDoc(doc(db, "tenants", tenantId), {
      name: profile.name.trim(),
      contactEmail: profile.contactEmail.trim(),
      contactPhone: profile.contactPhone.trim(),
      address: profile.address.trim(),
      logoUrl,
    });
    setProfile({ ...profile, logoUrl });
    setLogoFile(null);
    setProfileDirty(false);
  }

  async function savePayroll() {
    if (!tenantId || !uid || !payrollDraft) return;
    const settings = draftToSettings(payrollDraft);
    await setDoc(doc(db, "tenants", tenantId, "settings", "payroll"), {
      ...serializePayrollSettings(settings),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    setPayrollDirty(false);
  }

  async function saveCalendar() {
    if (!tenantId || !uid) return;
    await setDoc(doc(db, "tenants", tenantId, "settings", "calendar"), {
      ...calendarPreferences,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    setCalendarDirty(false);
  }

  function editProfile(next: CompanyProfile) {
    setProfile(next);
    setProfileDirty(true);
  }

  function editCalendar(next: CalendarPreferences) {
    setCalendarPreferences(next);
    setCalendarDirty(true);
  }

  function updatePayrollDraft<K extends keyof PayrollDraft>(
    key: K,
    value: PayrollDraft[K]
  ) {
    setPayrollDraft((current) =>
      current ? { ...current, [key]: value } : current
    );
    setPayrollDirty(true);
  }

  // Writes every section with unsaved edits; one failing section does not block the others.
  async function saveAll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const pending = [...registry.entries.entries()].flatMap(([label, read]) => {
      const entry = read();
      return entry?.dirty ? [{ label, save: entry.save }] : [];
    });
    setSaveError("");
    setSaveMessage("");
    if (pending.length === 0) {
      setSaveMessage("There are no changes to save.");
      return;
    }
    setSaving(true);
    const results = await Promise.allSettled(pending.map(({ save }) => save()));
    const failures = results.flatMap((result, index) =>
      result.status === "rejected"
        ? [`${pending[index].label}: ${result.reason instanceof Error ? result.reason.message : "could not be saved."}`]
        : []
    );
    if (failures.length) setSaveError(failures.join(" "));
    if (failures.length < pending.length) {
      setSaveMessage(
        failures.length ? "The other changes were saved." : "Settings saved."
      );
    }
    setSaving(false);
  }

  const canEditProfile = role === "owner";
  const canEditPayroll = role === "owner" || role === "payroll" || role === "hr";
  const canEditCalendar = ["owner", "hr", "payroll"].includes(role);

  useSettingsSave(
    "Company profile",
    canEditProfile && !profileLoading && !profileLoadError ? saveProfile : null,
    profileDirty
  );
  useSettingsSave(
    "Payroll assumptions",
    features.has("payroll") && canEditPayroll && payrollDraft ? savePayroll : null,
    payrollDirty
  );
  useSettingsSave(
    "Leave and calendar",
    features.has("calendar") && canEditCalendar && !calendarLoading && !calendarLoadError ? saveCalendar : null,
    calendarDirty
  );

  if (pageLoading) {
    return <ScreenLoading pane label="Loading company settings" />;
  }

  if (pageError) {
    return (
      <main>
        <p role="alert" className="border border-line bg-surface p-5 text-sm text-danger">
          {pageError}
        </p>
      </main>
    );
  }

  return (
    <SettingsSaveContext.Provider value={registry}>
    <form onSubmit={saveAll} className="space-y-6">
    <main className="grid items-stretch gap-6 xl:grid-cols-2">
      <div className="xl:col-span-2">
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

      <SettingsSection
        title="Company profile"
        description="The company name appears in the workspace and on payslip documents. Contact details are saved with the company profile."
      >
        {profileLoading ? (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading company profile" segmentSize={6} />
          </div>
        ) : profileLoadError ? (
          <p role="alert" className="text-sm text-danger">
            {profileLoadError}
          </p>
        ) : canEditProfile ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div className="ui-panel flex h-24 w-32 items-center justify-center overflow-hidden border border-line bg-[var(--surface)]">
                {logoPreview ? (
                  <Image
                    src={logoPreview}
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
                    setProfileDirty(true);
                    setLogoPreview(
                      file ? URL.createObjectURL(file) : profile.logoUrl
                    );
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
                    editProfile({ ...profile, name: event.target.value })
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
                    editProfile({ ...profile, contactEmail: event.target.value })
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
                    editProfile({ ...profile, contactPhone: event.target.value })
                  }
                  maxLength={40}
                />
              </Field>
              <Field label="Company address">
                <textarea
                  className="field min-h-11"
                  value={profile.address}
                  onChange={(event) =>
                    editProfile({ ...profile, address: event.target.value })
                  }
                  maxLength={500}
                />
              </Field>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Company profile changes are restricted to the company owner.
          </p>
        )}
      </SettingsSection>

      {tenantId && uid && (role === "owner" || role === "hr") && (
        <SettingsGroup>
          <AppearanceSettings tenantId={tenantId} uid={uid} sub />
          <SettingsBlock
            sub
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
          </SettingsBlock>
        </SettingsGroup>
      )}

      {tenantId && uid && ((role === "owner" || role === "hr") && (features.has("leave") || features.has("notifications")) || (features.has("calendar") && canEditCalendar)) && (
        <SettingsGroup>
          {(role === "owner" || role === "hr") && features.has("leave") && <LeaveTypesSettings tenantId={tenantId} uid={uid} sub />}
          {(role === "owner" || role === "hr") && features.has("notifications") && <NotificationSettings tenantId={tenantId} uid={uid} sub />}
          {features.has("calendar") && canEditCalendar && (
            <SettingsBlock
              sub
              title="Leave and calendar"
              description="These company-wide preferences affect the calendar grid and the monthly leave-day overview in both dashboards."
            >
              {calendarLoading ? (
                <div className="flex justify-center py-4">
                  <SegmentedLoadingIndicator label="Loading calendar preferences" segmentSize={6} />
                </div>
              ) : calendarLoadError ? (
                <p role="alert" className="text-sm text-danger">
                  {calendarLoadError}
                </p>
              ) : (
                <div className="space-y-4">
                  <Field label="Company country">
                    <select className="field" value={calendarPreferences.countryCode} onChange={(event) => editCalendar({ ...calendarPreferences, countryCode: event.target.value })}>
                      <option value="">Select a country</option>
                      {SADC_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                    </select>
                  </Field>
                  <Field label="First day of the week">
                    <select
                      className="field"
                      value={calendarPreferences.weekStartsOn}
                      onChange={(event) =>
                        editCalendar({
                          ...calendarPreferences,
                          weekStartsOn: event.target.value === "0" ? 0 : 1,
                        })
                      }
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
                        editCalendar({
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
                </div>
              )}
            </SettingsBlock>
          )}
        </SettingsGroup>
      )}

      {features.has("attendance") && tenantId && uid && (role === "owner" || role === "hr") && (
        <Card className="h-full">
          <AttendanceSettings tenantId={tenantId} uid={uid} />
        </Card>
      )}

      {features.has("payroll") && <SettingsSection
        className="xl:col-span-2"
        title="Payroll assumptions"
        description="These controls change the calculation inputs for future payroll previews and runs."
      >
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
        {payrollLoading ? (
          <div className="flex justify-center py-4">
            <SegmentedLoadingIndicator label="Loading payroll settings" segmentSize={6} />
          </div>
        ) : payrollLoadError ? (
          <p role="alert" className="text-sm text-danger">
            {payrollLoadError}
          </p>
        ) : canEditPayroll && payrollDraft ? (
          <div className="space-y-5">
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
            <p className="border-t border-line pt-4 text-xs text-muted">
              Pay frequency: monthly · Currency: Emalangeni (E), stored in cents
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Payroll settings are restricted to the owner, payroll administrator
            or HR.
          </p>
        )}
      </SettingsSection>}

      {!(role === "owner" || role === "hr") && (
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
      )}

      <SettingsSection
        className="xl:col-span-2"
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
              {tenantId || "Unavailable"}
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
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-4 border border-line bg-surface p-4">
      {saveError && <p role="alert" className="mr-auto text-sm text-danger">{saveError}</p>}
      {saveMessage && <p role="status" className="mr-auto text-sm text-[var(--ok)]">{saveMessage}</p>}
      <SaveButton saving={saving} label="Save all settings" />
    </div>
    </form>
    </SettingsSaveContext.Provider>
  );
}
