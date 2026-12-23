"use client";

import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  buttonBack,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { formatMoney as formatCurrency } from "@/domain/money/money";
import type { SavedPayslip } from "@/domain/payroll/run";
import { useApiQuery, useMe } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";
import { downloadPayslipPdf } from "@/lib/payroll/downloadPayslip";
import ScreenLoading from "@/components/ScreenLoading";

function periodLabel(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function PayslipView() {
  const { period, empId } = useParams<{ period: string; empId: string }>();
  const { data: me } = useMe();
  const { data: slip, error: loadError } = useApiQuery<SavedPayslip>(`/pay-runs/${period}/payslips/${empId}`);
  const [error, setError] = useState("");
  const companyName = me?.company.name ?? "";
  const logoUrl = me?.company.logoUrl ?? "";

  if (!slip) {
    if (!loadError) return <ScreenLoading label="Loading payslip" />;
    return <main className="text-red-600">{errorMessage(loadError, "Could not load the payslip.")}</main>;
  }

  const formatMoney = (minor: number) => formatCurrency(minor, slip.currency);
  const isExample = slip.ratesLabel.includes("EXAMPLE");
  const isEstimate = slip.ratesLabel.includes("ESTIMATE");
  const earningLines = slip.lines.filter((l) => l.kind === "earning");
  const deductionLines = slip.lines.filter((l) => l.kind === "deduction");
  const payslip = slip;

  async function handleDownload() {
    try {
      await downloadPayslipPdf(companyName, period, payslip, logoUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the payslip."
      );
    }
  }

  return (
    <main className="max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/dashboard/payroll/${period}`}
          className={buttonBack}
        >
          ← Back to payslips
        </Link>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleDownload} className={buttonPrimary}>
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className={buttonSecondary}
          >
            Print
          </button>
        </div>
      </div>
      {error && <p className="mb-4 text-sm text-danger">{error}</p>}

      {(isExample || isEstimate) && (
        <div className="mb-6 rounded border border-yellow-400 bg-yellow-50 p-3 text-sm">
          {isExample
            ? "EXAMPLE RATES. This payslip is for testing only and is not a valid payslip."
            : "PAYROLL ESTIMATE. Verify the assumptions and eligibility before real pay."}
        </div>
      )}

      <table className="mb-6 w-full border border-line text-sm">
        <tbody>
          <tr>
            <td className="w-40 border-r border-line p-3 align-middle">
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={`${companyName} logo`}
                  width={128}
                  height={64}
                  unoptimized
                  className="h-16 w-32 object-contain"
                />
              ) : (
                <span className="text-xs text-muted">Company logo</span>
              )}
            </td>
            <td className="p-3 text-right align-middle">
              <h2 className="text-2xl font-bold">{companyName}</h2>
              <p className="text-sm text-muted">Payslip for {periodLabel(period)}</p>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="mb-6 w-full border border-line text-sm">
        <tbody>
          <tr>
            <td className="border-b border-r border-line px-3 py-2 text-muted">Employee</td>
            <td className="border-b border-line px-3 py-2 font-medium">{slip.fullName}</td>
          </tr>
          <tr>
            <td className="border-r border-line px-3 py-2 text-muted">Job title</td>
            <td className="px-3 py-2">{slip.jobTitle}</td>
          </tr>
        </tbody>
      </table>

      <table className="mb-6 w-full border border-line text-sm">
        <tbody>
          <tr className="border-b font-semibold">
            <td className="border-b border-line px-3 py-2" colSpan={2}>
              Earnings
            </td>
          </tr>
          <tr>
            <td className="border-b border-r border-line px-3 py-2">Basic salary</td>
            <td className="border-b border-line px-3 py-2 text-right">{formatMoney(slip.basicMinor)}</td>
          </tr>
          {earningLines.map((line, i) => (
            <tr key={`e${i}`}>
              <td className="border-b border-r border-line px-3 py-2">
                {line.name}
                {!line.taxable && (
                  <span className="text-xs text-gray-500"> (not taxable)</span>
                )}
              </td>
              <td className="border-b border-line px-3 py-2 text-right">{formatMoney(line.amountMinor)}</td>
            </tr>
          ))}
          <tr className="border-b font-semibold">
            <td className="border-b border-r border-line px-3 py-2">Gross pay</td>
            <td className="border-b border-line px-3 py-2 text-right">{formatMoney(slip.grossMinor)}</td>
          </tr>

          <tr className="border-b font-semibold">
            <td className="border-b border-line px-3 py-2" colSpan={2}>
              Deductions
            </td>
          </tr>
          <tr>
            <td className="border-b border-r border-line px-3 py-2">PAYE</td>
            <td className="border-b border-line px-3 py-2 text-right">{formatMoney(slip.payeMinor)}</td>
          </tr>
          <tr>
            <td className="border-b border-r border-line px-3 py-2">Provident fund (employee)</td>
            <td className="border-b border-line px-3 py-2 text-right">
              {formatMoney(slip.employeeContributionMinor)}
            </td>
          </tr>
          {deductionLines.map((line, i) => (
            <tr key={`d${i}`}>
              <td className="border-b border-r border-line px-3 py-2">{line.name}</td>
              <td className="border-b border-line px-3 py-2 text-right">{formatMoney(line.amountMinor)}</td>
            </tr>
          ))}

          <tr className="border-y-2 text-base font-bold">
            <td className="border-r border-line px-3 py-3">Net pay</td>
            <td className="px-3 py-3 text-right">{formatMoney(slip.netMinor)}</td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border border-line text-sm">
        <tbody>
          <tr>
            <td className="border-r border-line px-3 py-2 text-muted">
              Employer provident fund contribution (not deducted from pay)
            </td>
            <td className="px-3 py-2 text-right">
              {formatMoney(slip.employerContributionMinor)}
            </td>
          </tr>
        </tbody>
      </table>
    </main>
  );
}

export default function PayslipPage() {
  return (
    <Suspense
      fallback={
        <ScreenLoading label="Loading payslip" />
      }
    >
      <PayslipView />
    </Suspense>
  );
}