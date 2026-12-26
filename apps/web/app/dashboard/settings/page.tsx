"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import BusyLabel from "@/components/BusyLabel";
import AccountTab from "@/components/settings/AccountTab";
import CompanyTab, { type SavedProfile } from "@/components/settings/CompanyTab";
import PayrollTab from "@/components/settings/PayrollTab";
import TimeTab, { scheduleToDraft, type ScheduleDraft } from "@/components/settings/TimeTab";
import { useSession } from "@/components/Providers";
import ScreenLoading from "@/components/ScreenLoading";
import { Card, buttonPrimary, buttonSecondary } from "@/components/ui";
import type { Appearance, AttendanceSettings, CalendarSettings, LeaveTypeSettings, NotificationSettings } from "@/domain/companies/settings";
import { findPayrollPack } from "@/domain/countries/packs";
import { currencySymbol } from "@/domain/money/money";
import { serializePayrollSettings, type PayrollSettings } from "@/domain/payroll/settings";
import { can, type Permission } from "@/domain/permissions/permissions";
import { useMe, useRefreshApiData, useSettingsForm } from "@/hooks/useApi";
import { useUnsavedWarning } from "@/hooks/useUnsavedWarning";
import { api, errorMessage } from "@/lib/api";
import { draftToSettings, settingsToDraft, type PayrollDraft } from "@/lib/payroll-draft";
import { findProblem, uploadFile } from "@/lib/upload";

// "asOf" is the day the rates are for.
type PayrollReply = { asOf: string; settings: PayrollSettings | null };

const TABS = [
  { id: "company", label: "Company" },
  { id: "time", label: "Time and leave" },
  { id: "payroll", label: "Payroll" },
  { id: "account", label: "My account" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function SettingsPage() {
  // The open tab is kept in the address, which is only known in the browser.
  return (
    <Suspense fallback={<ScreenLoading label="Loading settings" />}>
      <Settings />
    </Suspense>
  );
}

function Settings() {
  const { email } = useSession();
  const { data: me } = useMe();
  const refreshApiData = useRefreshApiData();
  const asked = useSearchParams().get("tab");
  const tab: TabId = TABS.find(({ id }) => id === asked)?.id ?? "company";

  const may = (permission: Permission) => me !== undefined && can(me.role, permission);
  const reviewer = may("settings.attendance.update");

  const [logo, setLogo] = useState<{ file: File; preview: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const profile = useSettingsForm<SavedProfile>("/company", {
    loadFailed: "Could not load the company details.",
    send: (value) =>
      api<SavedProfile>("/company", "PATCH", {
        name: value.name,
        contactEmail: value.contactEmail,
        contactPhone: value.contactPhone,
        address: value.address,
      }),
  });
  const calendar = useSettingsForm<CalendarSettings>("/settings/calendar", { loadFailed: "Could not load the calendar settings." });
  const appearance = useSettingsForm<Appearance>("/settings/appearance", { loadFailed: "Could not load the company's look." });
  const schedule = useSettingsForm<AttendanceSettings | null, ScheduleDraft>(reviewer ? "/settings/attendance" : null, {
    loadFailed: "Could not load the working hours.",
    toDraft: scheduleToDraft,
    send: (draft) => api<AttendanceSettings>("/settings/attendance", "PUT", { ...draft, dailyHours: Number(draft.dailyHours) }),
  });
  const leaveTypes = useSettingsForm<LeaveTypeSettings>("/settings/leave-types", { loadFailed: "Could not load the leave settings." });
  const notifications = useSettingsForm<NotificationSettings>(reviewer ? "/settings/notifications" : null, {
    loadFailed: "Could not load the notification settings.",
  });
  const payroll = useSettingsForm<PayrollReply, PayrollDraft | null>("/settings/payroll", {
    loadFailed: "Could not load the payroll settings.",
    toDraft: ({ settings, asOf }) => (settings ? settingsToDraft(settings, asOf) : null),
    send: (draft) =>
      api<PayrollReply>("/settings/payroll", "PUT", {
        asOf: draft!.asOf,
        settings: serializePayrollSettings(draftToSettings(draft!)),
      }),
  });

  function chooseLogo(file: File | null) {
    const problem = file && findProblem("company_logo", file);
    setProblems(problem ? [problem] : []);
    if (file && !problem) setLogo({ file, preview: URL.createObjectURL(file) });
  }
  const logoPreview = logo?.preview ?? "";
  useEffect(() => () => { if (logoPreview) URL.revokeObjectURL(logoPreview); }, [logoPreview]);

  async function saveLogo() {
    if (!logo) return;
    await uploadFile("company_logo", logo.file);
    setLogo(null);
    void refreshApiData("/company");
  }

  // Each group is saved by its own API address, because different roles may
  // change different groups. The person only sees one Save button.
  const groups: { tab: TabId; name: string; dirty: boolean; save: () => Promise<void>; discard: () => void; refresh?: string }[] = [
    { tab: "company", name: "Logo", dirty: logo !== null, save: saveLogo, discard: () => setLogo(null), refresh: "/me" },
    { tab: "company", name: "Company details", ...profile, refresh: "/me" }, // the sidebar shows the name
    { tab: "company", name: "Look", ...appearance },
    { tab: "company", name: "Country and calendar", ...calendar, refresh: "/attendance" },
    { tab: "time", name: "Working hours", ...schedule, refresh: "/attendance" },
    { tab: "time", name: "Leave", ...leaveTypes },
    { tab: "time", name: "Notifications", ...notifications, refresh: "/leave-notifications" }, // shows or hides the bell
    { tab: "payroll", name: "Payroll", ...payroll, refresh: "/payroll" },
  ];
  const changed = groups.filter((group) => group.dirty);
  useUnsavedWarning(changed.length > 0);

  // "Saved" goes away by itself.
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 4000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  function openTab(id: TabId) {
    window.history.replaceState(null, "", `/dashboard/settings?tab=${id}`);
  }

  async function saveAll(event: FormEvent) {
    event.preventDefault();
    if (saving || changed.length === 0) return;
    setSaving(true);
    setProblems([]);
    setSaved(false);
    const failed: { tab: TabId; text: string }[] = [];
    for (const group of changed) {
      try {
        await group.save();
        if (group.refresh) void refreshApiData(group.refresh);
      } catch (error) {
        failed.push({ tab: group.tab, text: `${group.name}: ${errorMessage(error, "this could not be saved.")}` });
      }
    }
    setSaving(false);
    setProblems(failed.map(({ text }) => text));
    if (failed.length === 0) setSaved(true);
    else if (!failed.some((problem) => problem.tab === tab)) openTab(failed[0].tab);
  }

  function discardAll() {
    changed.forEach((group) => group.discard());
    setProblems([]);
  }

  return (
    <main className="page">
      <form onSubmit={saveAll} className="flex flex-1 flex-col">
        <div data-tip="settings-tabs" role="tablist" aria-label="Settings" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls="settings-panel"
              onClick={() => openTab(id)}
              className={`square -mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === id ? "border-accent text-main" : "border-transparent text-muted hover-tint"}`}
            >
              {label}
              {changed.some((group) => group.tab === id) && <span className="ml-1.5 text-accent" title="Unsaved changes">•<span className="sr-only"> unsaved changes</span></span>}
            </button>
          ))}
        </div>

        <Card flush className="flex-1">
          <div role="tabpanel" id="settings-panel" aria-labelledby={`tab-${tab}`}>
            {tab === "company" && (
              <CompanyTab
                profile={profile}
                canEditProfile={may("company.update")}
                logoPreview={logoPreview}
                onChooseLogo={chooseLogo}
                calendar={calendar}
                appearance={may("settings.appearance.update") ? appearance : null}
              />
            )}
            {tab === "time" && (
              <TimeTab
                timeZone={me?.company.timeZone ?? "UTC"}
                reviewer={reviewer}
                schedule={schedule}
                leaveTypes={leaveTypes}
                calendar={calendar}
                notifications={notifications}
              />
            )}
            {tab === "payroll" && (
              <PayrollTab
                form={payroll}
                pack={findPayrollPack(me?.company.countryCode)}
                symbol={me?.company.currency ? currencySymbol(me.company.currency) : ""}
              />
            )}
            {tab === "account" && <AccountTab email={email} role={me?.role ?? ""} companyId={me?.company.id ?? ""} />}
          </div>
        </Card>

        {(changed.length > 0 || problems.length > 0 || saved) && (
          <div className="motion-rise ui-panel sticky bottom-4 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 border border-line bg-surface p-3 pl-5 shadow-lg">
            {problems.length > 0 ? (
              <div role="alert" className="min-w-0 flex-1 text-sm text-danger">
                {problems.map((problem) => <p key={problem}>{problem}</p>)}
              </div>
            ) : (
              <p role="status" className={`text-sm ${saved && changed.length === 0 ? "text-[var(--ok)]" : "text-muted"}`}>
                {changed.length > 0 ? "You have unsaved changes." : "Settings saved."}
              </p>
            )}
            {changed.length > 0 && (
              <div className="flex gap-2">
                <button type="button" className={buttonSecondary} disabled={saving} onClick={discardAll}>Discard</button>
                <button type="submit" data-tip="settings-save" className={buttonPrimary} disabled={saving}><BusyLabel busy={saving} label="Saving">Save changes</BusyLabel></button>
              </div>
            )}
          </div>
        )}
      </form>
    </main>
  );
}
