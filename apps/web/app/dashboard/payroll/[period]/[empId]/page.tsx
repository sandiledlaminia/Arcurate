"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  buttonBack,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { downloadPayslipPdf } from "@/lib/payroll/downloadPayslip";
import ScreenLoading from "@/components/ScreenLoading";

type PayItemLine = {
  name: string;
  kind: "earning" | "deduction";
  taxable: boolean;
  amountCents: number;
};

type Payslip = {
  fullName: string;
  jobTitle: string;
  basicCents?: number; // payslips from before pay items don't have this
  lines?: PayItemLine[]; // ...or this
  grossCents: number;
  taxableCents: number;
  payeCents: number;
  employeeContributionCents: number;
  employerContributionCents: number;
  netCents: number;
  employerCostCents: number;
  ratesVersion: string;
};

function formatMoney(cents: number) {
  return (
    "E " +
    (cents / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function periodLabel(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function PayRow({
  label,
  amount,
  note,
  strong,
}: {
  label: string;
  amount: string;
  note?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 py-2 ${
        strong ? "font-semibold" : ""
      }`}
    >
      <dt className={strong ? "" : "text-muted"}>
        {label}
        {note && <span className="text-xs text-muted"> ({note})</span>}
      </dt>
      <dd className="shrink-0 tabular-nums">{amount}</dd>
    </div>
  );
}

function PayslipView() {
  const router = useRouter();
  const { period, empId } = useParams<{ period: string; empId: string }>();
  const [companyName, setCompanyName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [slip, setSlip] = useState<Payslip | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/login");
        return;
      }
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const tenantId = userSnap.data()?.tenantId;
        if (!tenantId) throw new Error("No company found for this account.");

        const tenantSnap = await getDoc(doc(db, "tenants", tenantId));
        setCompanyName(tenantSnap.data()?.name ?? "");
        setLogoUrl(
          typeof tenantSnap.data()?.logoUrl === "string"
            ? tenantSnap.data()?.logoUrl ?? ""
            : ""
        );

        const slipSnap = await getDoc(
          doc(db, "tenants", tenantId, "payRuns", period, "payslips", empId)
        );
        if (!slipSnap.exists()) throw new Error("Payslip not found.");
        setSlip(slipSnap.data() as Payslip);
        setStatus("ready");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not load the payslip."
        );
        setStatus("error");
      }
    });
    return () => unsubscribe();
  }, [router, period, empId]);

  if (status === "loading") {
    return (
      <ScreenLoading pane label="Loading payslip" />
    );
  }
  if (status === "error" || !slip)
    return <main className="text-red-600">{error}</main>;

  const isExample = slip.ratesVersion.includes("EXAMPLE");
  const isEstimate = slip.ratesVersion.includes("ESTIMATE");
  const basic = slip.basicCents ?? slip.grossCents;
  const earningLines = (slip.lines ?? []).filter((l) => l.kind === "earning");
  const deductionLines = (slip.lines ?? []).filter((l) => l.kind === "deduction");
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
    <main className="mx-auto max-w-2xl">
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
        <div
          role="note"
          className="mb-4 rounded-md border border-yellow-400 bg-yellow-50 p-3 text-sm text-yellow-900 print:hidden"
        >
          {isExample
            ? "EXAMPLE RATES. This payslip is for testing only and is not a valid payslip."
            : "PAYROLL ESTIMATE. Verify the assumptions and eligibility before real pay."}
        </div>
      )}

      <article className="overflow-hidden rounded-lg border border-line bg-surface text-sm shadow-sm print:shadow-none">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-4 py-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            {logoUrl && (
              <Image
                src={logoUrl}
                alt={`${companyName} logo`}
                width={128}
                height={64}
                unoptimized
                className="h-12 w-24 shrink-0 object-contain object-left"
              />
            )}
            <h2 className="truncate text-xl font-bold">{companyName}</h2>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Payslip
            </p>
            <p className="text-base font-semibold">{periodLabel(period)}</p>
          </div>
        </header>

        <dl className="grid gap-4 border-b border-line bg-hover px-4 py-4 sm:grid-cols-2 sm:px-6">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Employee</dt>
            <dd className="mt-0.5 font-medium">{slip.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Job title</dt>
            <dd className="mt-0.5 font-medium">{slip.jobTitle}</dd>
          </div>
        </dl>

        <div className="space-y-6 px-4 py-5 sm:px-6">
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              Earnings
            </h3>
            <dl className="divide-y divide-line">
              <PayRow label="Basic salary" amount={formatMoney(basic)} />
              {earningLines.map((line, i) => (
                <PayRow
                  key={`e${i}`}
                  label={line.name}
                  note={line.taxable ? undefined : "not taxable"}
                  amount={formatMoney(line.amountCents)}
                />
              ))}
              <PayRow strong label="Gross pay" amount={formatMoney(slip.grossCents)} />
            </dl>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
              Deductions
            </h3>
            <dl className="divide-y divide-line">
              <PayRow label="PAYE" amount={formatMoney(slip.payeCents)} />
              <PayRow
                label="Provident fund (employee)"
                amount={formatMoney(slip.employeeContributionCents)}
              />
              {deductionLines.map((line, i) => (
                <PayRow
                  key={`d${i}`}
                  label={line.name}
                  amount={formatMoney(line.amountCents)}
                />
              ))}
            </dl>
          </section>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line bg-hover px-4 py-4 text-lg font-bold sm:px-6">
          <span>Net pay</span>
          <span className="tabular-nums">{formatMoney(slip.netCents)}</span>
        </div>

        <p className="flex items-start justify-between gap-4 border-t border-line px-4 py-3 text-xs text-muted sm:px-6">
          <span>Employer provident fund contribution (not deducted from pay)</span>
          <span className="shrink-0 tabular-nums">
            {formatMoney(slip.employerContributionCents)}
          </span>
        </p>
      </article>
    </main>
  );
}

export default function PayslipPage() {
  return (
    <Suspense
      fallback={
        <ScreenLoading pane label="Loading payslip" />
      }
    >
      <PayslipView />
    </Suspense>
  );
}