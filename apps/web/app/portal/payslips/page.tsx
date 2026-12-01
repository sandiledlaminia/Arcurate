"use client";

import { useEffect, useState } from "react";
import {
  collectionGroup,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { Card, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { useEmployeePortal } from "@/components/EmployeePortalLayout";
import { db } from "@/lib/firebase";
import {
  calculateYearToDateTotals,
  downloadPayslipPdf,
  type PayslipPdfData,
} from "@/lib/payroll/downloadPayslip";

type Payslip = PayslipPdfData & {
  documentPath: string;
  employeeId: string;
  tenantId: string;
  period: string;
  taxableCents?: number;
};

function formatMoney(cents: number) {
  return `E ${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPeriod(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en", {
    month: "long",
    year: "numeric",
  });
}

function BreakdownRow({
  label,
  amount,
  strong,
}: {
  label: string;
  amount: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 py-2 ${
        strong ? "font-semibold" : ""
      }`}
    >
      <dt className={strong ? "" : "text-muted"}>{label}</dt>
      <dd className="shrink-0 tabular-nums">{amount}</dd>
    </div>
  );
}

export default function EmployeePayslipsPage() {
  const { tenantId, employeeId, companyName, logoUrl } = useEmployeePortal();
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const payslipQuery = query(
      collectionGroup(db, "payslips"),
      where("employeeId", "==", employeeId),
      where("tenantId", "==", tenantId),
      orderBy("period", "desc")
    );

    return onSnapshot(
      payslipQuery,
      (snapshot) => {
        setPayslips(
          snapshot.docs.map((item) => ({
            ...(item.data() as Omit<Payslip, "documentPath">),
            documentPath: item.ref.path,
          }))
        );
        setError("");
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
  }, [tenantId, employeeId]);

  async function handleDownload(payslip: Payslip) {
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
          <Card key={payslip.documentPath}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">
                  {formatPeriod(payslip.period)}
                </h2>
                <p className="text-sm text-muted">
                  {payslip.jobTitle} · {payslip.ratesVersion}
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
            {(payslip.ratesVersion.includes("EXAMPLE") || payslip.ratesVersion.includes("ESTIMATE")) && (
              <p className="mt-4 border border-line p-3 text-sm text-muted">
                {payslip.ratesVersion.includes("EXAMPLE")
                  ? "Example rates were used for this payslip. It is for testing only."
                  : "This payslip is an estimate; payroll assumptions and eligibility require verification."}
              </p>
            )}
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-hover p-4">
                <p className="text-sm text-muted">Gross pay</p>
                <p className="font-medium">{formatMoney(payslip.grossCents)}</p>
              </div>
              <div className="rounded-lg bg-hover p-4">
                <p className="text-sm text-muted">Deductions</p>
                <p className="font-medium">
                  {formatMoney(
                    payslip.grossCents -
                      payslip.netCents
                  )}
                </p>
              </div>
              <div className="rounded-lg bg-hover p-4">
                <p className="text-sm text-muted">Net pay</p>
                <p className="text-lg font-semibold">
                  {formatMoney(payslip.netCents)}
                </p>
              </div>
            </div>
            <details className="group mt-4 text-sm">
              <summary className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-accent">Payslip breakdown<span aria-hidden className="text-xs transition-transform group-open:rotate-180">?</span></summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <section className="rounded-lg bg-hover p-4">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                    Earnings
                  </h3>
                  <dl className="space-y-2.5">
                    <BreakdownRow
                      label="Basic salary"
                      amount={formatMoney(payslip.basicCents ?? payslip.grossCents)}
                    />
                    {(payslip.lines ?? [])
                      .filter((line) => line.kind === "earning")
                      .map((line, index) => (
                        <BreakdownRow
                          key={`earning-${line.name}-${index}`}
                          label={line.name}
                          amount={formatMoney(line.amountCents)}
                        />
                      ))}
                    <BreakdownRow
                      strong
                      label="Gross pay"
                      amount={formatMoney(payslip.grossCents)}
                    />
                  </dl>
                </section>
                <section className="rounded-lg bg-hover p-4">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                    Deductions
                  </h3>
                  <dl className="space-y-2.5">
                    <BreakdownRow label="PAYE" amount={formatMoney(payslip.payeCents)} />
                    <BreakdownRow
                      label="Provident fund (employee)"
                      amount={formatMoney(payslip.employeeContributionCents)}
                    />
                    {(payslip.lines ?? [])
                      .filter((line) => line.kind === "deduction")
                      .map((line, index) => (
                        <BreakdownRow
                          key={`deduction-${line.name}-${index}`}
                          label={line.name}
                          amount={formatMoney(line.amountCents)}
                        />
                      ))}
                    <BreakdownRow
                      strong
                      label="Net pay"
                      amount={formatMoney(payslip.netCents)}
                    />
                  </dl>
                </section>
              </div>
              <p className="mt-4 flex justify-between gap-4 text-xs text-muted">
                <span>
                  Employer provident fund contribution (not deducted from pay)
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatMoney(payslip.employerContributionCents)}
                </span>
              </p>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
