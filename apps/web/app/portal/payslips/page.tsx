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
            <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
              <div>
                <p className="text-sm text-muted">Gross pay</p>
                <p className="font-medium">{formatMoney(payslip.grossCents)}</p>
              </div>
              <div>
                <p className="text-sm text-muted">Deductions</p>
                <p className="font-medium">
                  {formatMoney(
                    payslip.grossCents -
                      payslip.netCents
                  )}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted">Net pay</p>
                <p className="text-lg font-semibold">
                  {formatMoney(payslip.netCents)}
                </p>
              </div>
            </div>
            <details className="mt-4 border-t border-line pt-4 text-sm">
              <summary className="cursor-pointer font-medium">Payslip breakdown</summary>
              <dl className="mt-3 space-y-2">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Basic salary</dt>
                  <dd>{formatMoney(payslip.basicCents ?? payslip.grossCents)}</dd>
                </div>
                {(payslip.lines ?? []).map((line, index) => (
                  <div
                    key={`${line.kind}-${line.name}-${index}`}
                    className="flex justify-between gap-4"
                  >
                    <dt className="text-muted">{line.name}</dt>
                    <dd>{formatMoney(line.amountCents)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">PAYE</dt>
                  <dd>{formatMoney(payslip.payeCents)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Provident fund (employee)</dt>
                  <dd>{formatMoney(payslip.employeeContributionCents)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Provident fund (employer)</dt>
                  <dd>{formatMoney(payslip.employerContributionCents)}</dd>
                </div>
              </dl>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
