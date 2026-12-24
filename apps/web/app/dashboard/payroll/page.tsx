"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { buttonBack } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { findPayrollPack } from "@/domain/countries/packs";
import { formatAmount } from "@/domain/money/money";
import type { PayrollPreview } from "@/domain/payroll/run";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, ApiError, errorMessage } from "@/lib/api";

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
  // The figures that were on screen when the box was ticked. If they change,
  // the box clears itself, because the new figures have not been checked.
  const [checkedFigures, setCheckedFigures] = useState<string | null>(null);
  const confirmed = preview !== undefined && checkedFigures === preview.fingerprint;
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");

  const alreadyRun = preview?.finalized ?? false;
  const rows = preview?.rows ?? [];
  const error =
    actionError || (!preview && loadError ? errorMessage(loadError, "Could not load payroll data.") : "");
  const formatMoney = (minor: number) => (preview ? formatAmount(minor, preview.currency) : "");

  // The server calculates again and saves its own figures.
  async function handleFinalize() {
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
      if (!result.alreadyFinalized) setMessage(`Payroll for ${period} was finalized and saved.`);
      await refreshApiData(path);
    } catch (err) {
      setActionError(errorMessage(err, "Could not finalize payroll."));
      if (err instanceof ApiError && err.code === "figures_changed") await refreshApiData(path);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="max-w-5xl">
      <Link href="/dashboard" className={buttonBack}>
        ← Back to dashboard
      </Link>
      {pack && (
        <div className="mb-6 rounded border border-yellow-400 bg-yellow-50 p-3 text-sm">
          {pack.text.payrollWarning}{" "}
          <Link href="/dashboard/settings?tab=payroll" className="underline">
            Review payroll assumptions
          </Link>
        </div>
      )}
      {preview && preview.changedRates.length > 0 && (
        <p role="status" className="mb-4 border border-line p-3 text-sm">
          Your company uses its own values, not the official ones, for: {preview.changedRates.join(", ")}.
        </p>
      )}
      {preview && preview.missingRates.length > 0 && (
        <p role="status" className="mb-4 border border-line p-3 text-sm">
          There is no official {preview.missingRates.join(" or ")} rate for {period}. This
          preview uses the nearest known rate.
        </p>
      )}
      {!preview && !error && (
        <div className="mb-4 flex justify-center py-4">
          <SegmentedLoadingIndicator label="Loading payroll" segmentSize={6} />
        </div>
      )}

      <div className="mb-6 flex items-center gap-3">
        <label htmlFor="period" className="text-sm">
          Pay period
        </label>
        <input
          id="period"
          type="month"
          className="rounded border p-2"
          value={period}
          onChange={(e) => {
            setSelectedPeriod(e.target.value);
            setMessage("");
            setActionError("");
          }}
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {message && <p className="mb-4 text-sm text-green-700">{message}</p>}
      {alreadyRun && !message && (
        <p className="mb-4 text-sm text-gray-700">
          Payroll for {period} has already been finalized. It cannot be changed.
        </p>
      )}

      {alreadyRun && period && (
        <p className="mb-4 text-sm">
          <Link href={`/dashboard/payroll/${period}`} className="underline">
            View payslips for {period} →
          </Link>
        </p>
      )}

      <table className="mb-6 w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-2">Employee</th>
            <th className="text-right">Gross</th>
            <th className="text-right">PAYE</th>
            <th className="text-right">Contribution</th>
            <th className="text-right">Net pay</th>
            <th className="text-right">Employer cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.employeeId} className="border-b">
              <td className="py-2">{row.fullName}</td>
              <td className="text-right">{formatMoney(row.grossMinor)}</td>
              <td className="text-right">{formatMoney(row.payeMinor)}</td>
              <td className="text-right">
                {formatMoney(row.employeeContributionMinor)}
              </td>
              <td className="text-right">{formatMoney(row.netMinor)}</td>
              <td className="text-right">{formatMoney(row.employerCostMinor)}</td>
            </tr>
          ))}
          {rows.length === 0 && preview && (
            <tr>
              <td colSpan={6} className="py-4 text-gray-500">
                No active employees. Add some on the employees page first.
              </td>
            </tr>
          )}
        </tbody>
        {preview && rows.length > 0 && (
          <tfoot>
            <tr className="font-bold">
              <td className="py-2">Totals</td>
              <td className="text-right">{formatMoney(preview.totals.grossMinor)}</td>
              <td className="text-right">{formatMoney(preview.totals.payeMinor)}</td>
              <td className="text-right">{formatMoney(preview.totals.employeeContributionMinor)}</td>
              <td className="text-right">{formatMoney(preview.totals.netMinor)}</td>
              <td className="text-right">{formatMoney(preview.totals.employerCostMinor)}</td>
            </tr>
          </tfoot>
        )}
      </table>

      {preview && !alreadyRun && preview.problem && rows.length > 0 && (
        <p role="status" className="mb-4 text-sm text-danger">{preview.problem}</p>
      )}
      {preview && preview.partMonth.length > 0 && (
        <p role="status" className="mb-4 border border-line p-3 text-sm">
          Started or left during {period}: {preview.partMonth.join(", ")}. The figures show a
          full month&apos;s pay. Add a deduction for the days they did not work.
        </p>
      )}
      {preview && !alreadyRun && !preview.problem && (
        <label className="mb-4 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={confirmed}
            onChange={(event) => setCheckedFigures(event.target.checked ? preview.fingerprint : null)}
          />
          <span>
            I have checked the deductions, allowances and working days for {period}.
            <span className="mt-1 block text-xs text-muted">
              Pay is a full month for everyone. For missed days, add a deduction to the
              employee first, and remove it before the next month. Finalized payroll
              cannot be changed.
            </span>
          </span>
        </label>
      )}

      <button
        onClick={handleFinalize}
        disabled={saving || alreadyRun || !confirmed || preview?.problem !== null}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
      >
        {saving ? (
          <SegmentedLoadingIndicator label="Finalizing payroll" segmentSize={3} />
        ) : (
          "Finalize payroll"
        )}
      </button>
    </main>
  );
}