"use client";

import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { buttonBack, buttonPrimary } from "@/components/ui";
import { formatAmount } from "@/domain/money/money";
import type { SavedPayslip } from "@/domain/payroll/run";
import { useApiQuery, useMe } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";
import { downloadPayslipPdf } from "@/lib/payroll/downloadPayslip";
import ScreenLoading from "@/components/ScreenLoading";

function PayslipList() {
  const { period } = useParams<{ period: string }>();
  const { data: me } = useMe();
  const { data, error: loadError } = useApiQuery<{ payslips: SavedPayslip[] }>(`/pay-runs/${period}/payslips`);
  const [error, setError] = useState("");

  async function handleDownload(slip: SavedPayslip) {
    try {
      await downloadPayslipPdf(me?.company.name ?? "", period, slip, me?.company.logoUrl ?? "");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the payslip."
      );
    }
  }

  if (!data) {
    if (!loadError) return <ScreenLoading label="Loading payslips" />;
    return <main className="text-red-600">{errorMessage(loadError, "Could not load payslips.")}</main>;
  }
  const slips = data.payslips;

  return (
    <main className="max-w-3xl">
      <Link href="/dashboard/payroll" className={buttonBack}>
        ← Back to payroll
      </Link>
      {error && <p className="mb-4 text-sm text-danger">{error}</p>}

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-2">Employee</th>
            <th>Job title</th>
            <th className="text-right">Gross</th>
            <th className="text-right">Net pay</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {slips.map((s) => (
            <tr key={s.id} className="border-b">
              <td className="py-2">{s.fullName}</td>
              <td>{s.jobTitle}</td>
              <td className="text-right">{formatAmount(s.grossMinor, s.currency)}</td>
              <td className="text-right">{formatAmount(s.netMinor, s.currency)}</td>
              <td className="text-right">
                <button
                  type="button"
                  onClick={() => handleDownload(s)}
                  className={buttonPrimary}
                >
                  Download
                </button>
              </td>
            </tr>
          ))}
          {slips.length === 0 && (
            <tr>
              <td colSpan={5} className="py-4 text-gray-500">
                No payslips found for this period.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </main>
  );
}

export default function PayslipListPage() {
  return (
    <Suspense
      fallback={
        <ScreenLoading label="Loading payslips" />
      }
    >
      <PayslipList />
    </Suspense>
  );
}