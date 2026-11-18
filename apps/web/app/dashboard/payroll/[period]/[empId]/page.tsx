"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  buttonBack,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { downloadPayslipPdf } from "@/lib/payroll/downloadPayslip";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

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

function PayslipView() {
  const router = useRouter();
  const { period, empId } = useParams<{ period: string; empId: string }>();
  const [companyName, setCompanyName] = useState("");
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

        const slipSnap = await getDoc(
          doc(db, "tenants", tenantId, "payRuns", period, "payslips", empId)
        );
        if (!slipSnap.exists()) throw new Error("Payslip not found.");
        setSlip(slipSnap.data() as Payslip);
        setStatus("ready");
      } catch (err: any) {
        setError(err.message);
        setStatus("error");
      }
    });
    return () => unsubscribe();
  }, [router, period, empId]);

  if (status === "loading") {
    return (
      <main className="flex items-center gap-3 text-sm text-muted">
        <SegmentedLoadingIndicator label="Loading payslip" />
        <span>Loading...</span>
      </main>
    );
  }
  if (status === "error" || !slip)
    return <main className="text-red-600">{error}</main>;

  const isExample = slip.ratesVersion.includes("EXAMPLE");
  const basic = slip.basicCents ?? slip.grossCents;
  const earningLines = (slip.lines ?? []).filter((l) => l.kind === "earning");
  const deductionLines = (slip.lines ?? []).filter((l) => l.kind === "deduction");
  const payslip = slip;

  function handleDownload() {
    try {
      downloadPayslipPdf(companyName, period, payslip);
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

      {isExample && (
        <div className="mb-6 rounded border border-yellow-400 bg-yellow-50 p-3 text-sm">
          EXAMPLE RATES. This payslip is for testing only and is not a valid
          payslip.
        </div>
      )}

      <div className="mb-6 border-b pb-4">
        <h2 className="text-2xl font-bold">{companyName}</h2>
        <p className="text-sm text-gray-600">
          Payslip for {periodLabel(period)}
        </p>
      </div>

      <div className="mb-6 text-sm">
        <p>
          <span className="text-gray-600">Employee: </span>
          {slip.fullName}
        </p>
        <p>
          <span className="text-gray-600">Job title: </span>
          {slip.jobTitle}
        </p>
      </div>

            <table className="mb-6 w-full text-sm">
        <tbody>
          <tr className="border-b font-semibold">
            <td className="py-2" colSpan={2}>
              Earnings
            </td>
          </tr>
          <tr>
            <td className="py-1">Basic salary</td>
            <td className="text-right">{formatMoney(basic)}</td>
          </tr>
          {earningLines.map((line, i) => (
            <tr key={`e${i}`}>
              <td className="py-1">
                {line.name}
                {!line.taxable && (
                  <span className="text-xs text-gray-500"> (not taxable)</span>
                )}
              </td>
              <td className="text-right">{formatMoney(line.amountCents)}</td>
            </tr>
          ))}
          <tr className="border-b font-semibold">
            <td className="py-2">Gross pay</td>
            <td className="text-right">{formatMoney(slip.grossCents)}</td>
          </tr>

          <tr className="border-b font-semibold">
            <td className="pt-4 pb-2" colSpan={2}>
              Deductions
            </td>
          </tr>
          <tr>
            <td className="py-1">PAYE</td>
            <td className="text-right">{formatMoney(slip.payeCents)}</td>
          </tr>
          <tr>
            <td className="py-1">Provident fund (employee)</td>
            <td className="text-right">
              {formatMoney(slip.employeeContributionCents)}
            </td>
          </tr>
          {deductionLines.map((line, i) => (
            <tr key={`d${i}`}>
              <td className="py-1">{line.name}</td>
              <td className="text-right">{formatMoney(line.amountCents)}</td>
            </tr>
          ))}

          <tr className="border-y-2 text-base font-bold">
            <td className="py-3">Net pay</td>
            <td className="text-right">{formatMoney(slip.netCents)}</td>
          </tr>
        </tbody>
      </table>

      <p className="text-xs text-gray-600">
        Employer provident fund contribution (not deducted from pay):{" "}
        {formatMoney(slip.employerContributionCents)}
      </p>
    </main>
  );
}

export default function PayslipPage() {
  return (
    <Suspense
      fallback={
        <main className="flex items-center gap-3 text-sm text-muted">
          <SegmentedLoadingIndicator label="Loading payslip" />
          <span>Loading...</span>
        </main>
      }
    >
      <PayslipView />
    </Suspense>
  );
}