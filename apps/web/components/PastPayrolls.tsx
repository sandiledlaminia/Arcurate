"use client";

import Link from "next/link";
import { Card, CardHeader, buttonSmall } from "@/components/ui";
import { formatMoney } from "@/domain/money/money";
import type { PastRun } from "@/domain/payroll/run";
import { useApiQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";
import { formatPeriod } from "@/lib/calendar";

// Every finished month, with its payslips. On the payroll page, choosing a
// month also opens it there.
export default function PastPayrolls({ onOpen }: { onOpen?: (period: string) => void }) {
  const { data, error, isPending } = useApiQuery<{ payRuns: PastRun[] }>("/pay-runs");
  const runs = data?.payRuns ?? [];
  return (
    <Card flush>
      <CardHeader title="Past payrolls" />
      {runs.length === 0 ? (
        <p className={`px-5 py-4 text-sm ${error ? "text-danger" : "text-muted"}`}>
          {error ? errorMessage(error, "Could not load past payrolls.") : isPending ? "Loading…" : "Finalized months are kept here."}
        </p>
      ) : (
        <div className="max-h-80 overflow-auto">
          <table className="data-table">
            <thead><tr><th>Month</th><th className="num">People</th><th className="num">Net pay</th><th className="num">Cost to company</th><th><span className="sr-only">Payslips</span></th></tr></thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.period}>
                  <td className="whitespace-nowrap font-medium">
                    {onOpen ? (
                      <button type="button" className="underline-offset-2 hover:underline" onClick={() => onOpen(run.period)}>{formatPeriod(run.period)}</button>
                    ) : formatPeriod(run.period)}
                  </td>
                  <td className="num">{run.employeeCount}</td>
                  <td className="num font-medium">{formatMoney(run.netMinor, run.currency)}</td>
                  <td className="num text-muted">{formatMoney(run.employerCostMinor, run.currency)}</td>
                  <td className="text-right"><Link href={`/dashboard/payroll/${run.period}`} className={buttonSmall}>Payslips</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
