"use client";

import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Card, buttonBack, buttonSmall } from "@/components/ui";
import { formatMoney } from "@/domain/money/money";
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
    return <main className="text-sm text-danger">{errorMessage(loadError, "Could not load payslips.")}</main>;
  }
  const slips = data.payslips;

  return (
    <main className="page">
      <Link href="/dashboard/payroll" className={buttonBack}>← Back to payroll</Link>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Card flush className="flex-1">
        {slips.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">There are no payslips for this month.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Employee</th><th>Job title</th><th className="num">Gross</th><th className="num">Net pay</th><th><span className="sr-only">Payslip</span></th></tr></thead>
              <tbody>
                {slips.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">{s.fullName}</td>
                    <td>{s.jobTitle}</td>
                    <td className="num">{formatMoney(s.grossMinor, s.currency)}</td>
                    <td className="num">{formatMoney(s.netMinor, s.currency)}</td>
                    <td>
                      <span className="flex justify-end gap-2">
                        <Link href={`/dashboard/payroll/${period}/${s.employeeId}`} className={buttonSmall}>View</Link>
                        <button type="button" onClick={() => handleDownload(s)} className={buttonSmall}>Download PDF</button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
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
