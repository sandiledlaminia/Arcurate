"use client";

import { useState } from "react";
import { Card, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { useEmployeePortal } from "@/components/EmployeePortalLayout";
import { formatMoney } from "@/domain/money/money";
import type { SavedPayslip } from "@/domain/payroll/run";
import { payslipWarning } from "@/domain/payroll/pack";
import { useApiQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";
import {
  calculateYearToDateTotals,
  downloadPayslipPdf,
} from "@/lib/payroll/downloadPayslip";

function formatPeriod(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en", {
    month: "long",
    year: "numeric",
  });
}

export default function EmployeePayslipsPage() {
  const { companyName, logoUrl } = useEmployeePortal();
  const { data, error: loadError, isPending: loading } = useApiQuery<{ payslips: SavedPayslip[] }>("/me/payslips");
  const payslips = data?.payslips ?? [];
  const [downloadError, setError] = useState("");
  const error = downloadError || (!data && loadError ? errorMessage(loadError, "Could not load payslips.") : "");

  async function handleDownload(payslip: SavedPayslip) {
    try {
      const yearToDate = calculateYearToDateTotals(payslips, payslip.period);
      await downloadPayslipPdf(
        companyName,
        payslip.period,
        { ...payslip, yearToDate },
        logoUrl
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the payslip."
      );
    }
  }

  return (
    <div className="max-w-5xl">
      <p className="mb-6 text-sm text-muted">
        Only finalized payslips for your employee profile are shown here.
      </p>
      {error && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}
        </p>
      )}
      {loading && (
        <div className="flex justify-center py-4">
          <SegmentedLoadingIndicator label="Loading payslips" segmentSize={6} />
        </div>
      )}
      {!loading && payslips.length === 0 && !error && (
        <Card>
          <p className="text-sm text-muted">
            No finalized payslips are available for your profile yet.
          </p>
        </Card>
      )}
      <div className="space-y-4">
        {payslips.map((payslip) => (
          <Card key={payslip.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">
                  {formatPeriod(payslip.period)}
                </h2>
                <p className="text-sm text-muted">
                  {payslip.jobTitle} · {payslip.ratesLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownload(payslip)}
                className={buttonSecondary}
              >
                Download PDF
              </button>
            </div>
            {payslipWarning(payslip.ratesLabel) && (
              <p className="mt-4 border border-line p-3 text-sm text-muted">
                {payslip.ratesLabel.includes("TRAINING")
                  ? payslipWarning(payslip.ratesLabel)
                  : payslip.ratesLabel.includes("EXAMPLE")
                    ? "Example rates were used for this payslip. It is for testing only."
                    : "This payslip is an estimate; payroll assumptions and eligibility require verification."}
              </p>
            )}
            <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
              <div>
                <p className="text-sm text-muted">Gross pay</p>
                <p className="font-medium">{formatMoney(payslip.grossMinor, payslip.currency)}</p>
              </div>
              <div>
                <p className="text-sm text-muted">Deductions</p>
                <p className="font-medium">
                  {formatMoney(payslip.grossMinor - payslip.netMinor, payslip.currency)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted">Net pay</p>
                <p className="text-lg font-semibold">
                  {formatMoney(payslip.netMinor, payslip.currency)}
                </p>
              </div>
            </div>
            <details className="mt-4 border-t border-line pt-4 text-sm">
              <summary className="cursor-pointer font-medium">Payslip breakdown</summary>
              <dl className="mt-3 space-y-2">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Basic salary</dt>
                  <dd>{formatMoney(payslip.basicMinor, payslip.currency)}</dd>
                </div>
                {payslip.lines.map((line, index) => (
                  <div
                    key={`${line.kind}-${line.name}-${index}`}
                    className="flex justify-between gap-4"
                  >
                    <dt className="text-muted">{line.name}</dt>
                    <dd>{formatMoney(line.amountMinor, payslip.currency)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">PAYE</dt>
                  <dd>{formatMoney(payslip.payeMinor, payslip.currency)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Provident fund (employee)</dt>
                  <dd>{formatMoney(payslip.employeeContributionMinor, payslip.currency)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Provident fund (employer)</dt>
                  <dd>{formatMoney(payslip.employerContributionMinor, payslip.currency)}</dd>
                </div>
              </dl>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
