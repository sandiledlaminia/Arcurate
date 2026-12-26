"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import PastPayrolls from "@/components/PastPayrolls";
import PaySplit, { PAY_COLORS, PayDot, otherDeductions } from "@/components/PaySplit";
import { Avatar, Badge, Card, CardHeader, Notice, buttonPrimary, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { findPayrollPack } from "@/domain/countries/packs";
import { formatAmount, formatMoney } from "@/domain/money/money";
import type { Employee } from "@/domain/employees/employee";
import { payrollCsv } from "@/domain/payroll/csv";
import { movePeriod, nextPeriodToRun } from "@/domain/payroll/period";
import type { PastRun, PayrollPreview } from "@/domain/payroll/run";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, ApiError, errorMessage } from "@/lib/api";
import { formatPeriod } from "@/lib/calendar";

function subscribeToPeriodChange(onStoreChange: () => void) {
  const interval = window.setInterval(onStoreChange, 60_000);
  return () => window.clearInterval(interval);
}

function getCurrentPeriod() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getServerPeriod() {
  return "";
}

export default function PayrollPage() {
  const { data: me } = useMe();
  const pack = findPayrollPack(me?.company.countryCode);
  const refreshApiData = useRefreshApiData();
  const currentPeriod = useSyncExternalStore(
    subscribeToPeriodChange,
    getCurrentPeriod,
    getServerPeriod
  );
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const period = selectedPeriod ?? currentPeriod;
  const path = period ? `/payroll/preview/${period}` : null;
  const { data: preview, error: loadError } = useApiQuery<PayrollPreview>(path);
  const { data: past } = useApiQuery<{ payRuns: PastRun[] }>("/pay-runs");
  const employeesQuery = useApiQuery<{ employees: Employee[] }>("/employees"); // for photos and job titles
  // The figures that were on screen when the box was ticked. If they change,
  // the box clears itself, because the new figures have not been checked.
  const [checkedFigures, setCheckedFigures] = useState<string | null>(null);
  const confirmed = preview !== undefined && checkedFigures === preview.fingerprint;
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");

  const alreadyRun = preview?.finalized ?? false;
  const rows = preview?.rows ?? [];
  // Where "New payroll" goes. Empty until both answers are known.
  const newPeriod = past && currentPeriod ? nextPeriodToRun(past.payRuns.map((run) => run.period), currentPeriod) : "";
  const error =
    actionError || (!preview && loadError ? errorMessage(loadError, "Could not load payroll data.") : "");

  // The server calculates again and saves its own figures.
  async function handleRun() {
    if (!preview || !path || !confirmed || saving) return;
    setSaving(true);
    setActionError("");
    setMessage("");
    try {
      const result = await api<{ alreadyFinalized: boolean }>("/pay-runs", "POST", {
        period,
        fingerprint: preview.fingerprint,
        confirmed: true,
      });
      if (!result.alreadyFinalized) setMessage(`Payroll for ${formatPeriod(period)} was run and saved.`);
      void refreshApiData("/pay-runs");
      await refreshApiData(path);
    } catch (err) {
      setActionError(errorMessage(err, "Could not run payroll."));
      if (err instanceof ApiError && err.code === "figures_changed") await refreshApiData(path);
    } finally {
      setSaving(false);
    }
  }

  const month = period ? formatPeriod(period) : "";
  const fundName = pack?.text.fundName ?? "Contribution";
  // Only shown when someone has one, so that each line always adds up.
  const showOther = rows.some((row) => otherDeductions(row) !== 0);
  const people = new Map(employeesQuery.data?.employees.map((employee) => [employee.id, employee]));

  function openMonth(next: string | null) {
    setSelectedPeriod(next);
    setMessage("");
    setActionError("");
  }

  function moveMonth(by: number) {
    openMonth(movePeriod(period, by));
  }

  function exportCsv() {
    if (!preview) return;
    // The first character tells Excel that the file may contain accented letters.
    const file = new Blob(["\uFEFF", payrollCsv(preview, fundName)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payroll-${preview.period}${preview.finalized ? "" : "-not-run"}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="page">
      {preview && preview.changedRates.length > 0 && (
        <Notice role="status">
          Your company uses its own values, not the official ones, for: {preview.changedRates.join(", ")}.
        </Notice>
      )}
      {preview && preview.missingRates.length > 0 && (
        <Notice role="status">
          There is no official {preview.missingRates.join(" or ")} rate for {month}. These figures use the nearest known rate.
        </Notice>
      )}
      {preview && preview.partMonth.length > 0 && (
        <Notice role="status">
          Started or left during {month}: {preview.partMonth.join(", ")}. The figures show a full month&apos;s pay. Add a
          deduction for the days they did not work.
        </Notice>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p role="status" className="text-sm text-[var(--ok)]">{message}</p>}

      <Card flush>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="joined flex">
              <button type="button" aria-label="Month before" className={`${buttonSecondary} !px-2.5`} disabled={!period} onClick={() => moveMonth(-1)}><ChevronLeft size={18} /></button>
              <input
                aria-label="Pay month"
                type="month"
                className="field !w-44 !border-x-0"
                value={period}
                onChange={(event) => openMonth(event.target.value || null)} // an emptied field goes back to this month
              />
              <button type="button" aria-label="Month after" className={`${buttonSecondary} !px-2.5`} disabled={!period} onClick={() => moveMonth(1)}><ChevronRight size={18} /></button>
            </div>
            {preview && <Badge tone={alreadyRun ? "green" : "gray"}>{alreadyRun ? "Finalized" : "Not run yet"}</Badge>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rows.length > 0 && <button type="button" className={buttonSecondary} onClick={exportCsv}><Download size={16} />Export CSV</button>}
            {alreadyRun && <Link href={`/dashboard/payroll/${period}`} className={buttonSecondary}>View payslips</Link>}
            {/* Hidden on the month it would open. That month has "Run payroll" instead. */}
            {newPeriod && newPeriod !== period && (
              <button type="button" className={alreadyRun ? buttonPrimary : buttonSecondary} onClick={() => openMonth(newPeriod)}><Plus size={16} />New payroll</button>
            )}
          </div>
        </div>

        {!preview && !error && (
          <div className="flex justify-center py-12">
            <SegmentedLoadingIndicator label="Loading payroll" segmentSize={6} />
          </div>
        )}
        {preview && rows.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-muted">
            Nobody to pay in {month}. <Link href="/dashboard/employees" className="underline">Add an employee</Link> first.
          </p>
        )}

        {preview && rows.length > 0 && (
          <>
            <div className="border-b border-line px-5 py-5">
              <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
                <div>
                  <p className="text-sm text-muted"><PayDot part="net" />Net pay for {rows.length} {rows.length === 1 ? "person" : "people"}</p>
                  <p className="mt-1 text-4xl font-semibold tracking-tight">{formatMoney(preview.totals.netMinor, preview.currency)}</p>
                </div>
                <dl className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
                  <Total label="Gross pay" minor={preview.totals.grossMinor} currency={preview.currency} />
                  <Total label="PAYE" part="tax" minor={preview.totals.payeMinor} currency={preview.currency} />
                  <Total label={fundName} part="fund" minor={preview.totals.employeeContributionMinor} currency={preview.currency} />
                  {showOther && <Total label="Other deductions" part="other" minor={otherDeductions(preview.totals)} currency={preview.currency} />}
                  <Total label="Cost to company" minor={preview.totals.employerCostMinor} currency={preview.currency} />
                </dl>
              </div>
              <PaySplit pay={preview.totals} currency={preview.currency} fundName={fundName} className="mt-3" />
            </div>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th className="num">Gross</th>
                    <th className="w-[22%] min-w-36">Where it goes</th>
                    <th className="num">PAYE</th>
                    <th className="num">{fundName}</th>
                    {showOther && <th className="num">Other</th>}
                    <th className="num">Net pay</th>
                    <th className="num">Cost to company</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const person = people.get(row.employeeId);
                    return (
                      <tr key={row.employeeId}>
                        <td>
                          <Link href={`/dashboard/employees/${row.employeeId}`} className="flex items-center gap-3">
                            <Avatar name={row.fullName} photoUrl={person?.photoUrl ?? undefined} />
                            <span className="whitespace-nowrap">
                              <span className="block font-medium">{row.fullName}</span>
                              {person && <span className="block text-xs text-muted">{person.jobTitle}</span>}
                            </span>
                          </Link>
                        </td>
                        <td className="num">{formatAmount(row.grossMinor, preview.currency)}</td>
                        <td><PaySplit pay={row} currency={preview.currency} fundName={fundName} /></td>
                        <td className="num text-muted">{formatAmount(row.payeMinor, preview.currency)}</td>
                        <td className="num text-muted">{formatAmount(row.employeeContributionMinor, preview.currency)}</td>
                        {showOther && <td className="num text-muted">{formatAmount(otherDeductions(row), preview.currency)}</td>}
                        <td className={`num text-base font-semibold ${row.netMinor < 0 ? "text-danger" : ""}`}>{formatAmount(row.netMinor, preview.currency)}</td>
                        <td className="num text-muted">{formatAmount(row.employerCostMinor, preview.currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {preview && !alreadyRun && rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-tint px-5 py-4">
            {preview.problem ? (
              <p role="status" className="min-w-0 flex-1 text-sm text-danger">{preview.problem}</p>
            ) : (
              <label data-tip="payroll-check" className="flex min-w-60 flex-1 items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0"
                  checked={confirmed}
                  onChange={(event) => setCheckedFigures(event.target.checked ? preview.fingerprint : null)}
                />
                <span>
                  I have checked the deductions, allowances and working days for {month}.
                  <span className="mt-1 block text-xs text-muted">
                    Everyone gets a full month&apos;s pay. For missed days, add a deduction to the employee first, and remove
                    it before the next month. Once you run payroll, it cannot be changed.
                  </span>
                </span>
              </label>
            )}
            <button type="button" data-tip="payroll-run" onClick={handleRun} disabled={saving || !confirmed || preview.problem !== null} className={buttonPrimary}>
              {saving ? <SegmentedLoadingIndicator label="Running payroll" segmentSize={3} /> : "Run payroll"}
            </button>
          </div>
        )}
      </Card>

      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <PastPayrolls onOpen={openMonth} />
        {pack && (
          <Card flush>
            <CardHeader title="Before you pay"><Link href="/dashboard/settings?tab=payroll" className="text-sm text-muted underline underline-offset-2">Check the rates</Link></CardHeader>
            <p className="px-5 py-4 text-sm text-muted">{pack.text.payrollWarning}</p>
          </Card>
        )}
      </div>
    </main>
  );
}

function Total({ label, minor, currency, part }: { label: string; minor: number; currency: string; part?: keyof typeof PAY_COLORS }) {
  return (
    <div>
      <dt className="text-muted">{part && <PayDot part={part} />}{label}</dt>
      <dd className="mt-1 text-base font-semibold">{formatMoney(minor, currency)}</dd>
    </div>
  );
}
