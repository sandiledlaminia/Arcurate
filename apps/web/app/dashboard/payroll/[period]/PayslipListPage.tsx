"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, getDocs, orderBy, query } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { buttonBack, buttonPrimary } from "@/components/ui";
import { downloadPayslipPdf, type PayslipPdfData } from "@/lib/payroll/downloadPayslip";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

type PayslipRow = PayslipPdfData & {
  id: string;
};

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function PayslipList() {
  const router = useRouter();
  const { period } = useParams<{ period: string }>();
  const [slips, setSlips] = useState<PayslipRow[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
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

        const q = query(
          collection(db, "tenants", tenantId, "payRuns", period, "payslips"),
          orderBy("fullName")
        );
        const snap = await getDocs(q);
        setSlips(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PayslipRow, "id">),
          }))
        );
        setStatus("ready");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not load payslips."
        );
        setStatus("error");
      }
    });
    return () => unsubscribe();
  }, [router, period]);

  async function handleDownload(slip: PayslipRow) {
    try {
      await downloadPayslipPdf(companyName, period, slip, logoUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the payslip."
      );
    }
  }

  if (status === "loading") {
    return (
      <main className="flex items-center gap-3 text-sm text-muted">
        <SegmentedLoadingIndicator label="Loading payslips" />
        <span>Loading...</span>
      </main>
    );
  }
  if (status === "error") return <main className="text-red-600">{error}</main>;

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
              <td className="text-right">{formatMoney(s.grossCents)}</td>
              <td className="text-right">{formatMoney(s.netCents)}</td>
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
        <main className="flex items-center gap-3 text-sm text-muted">
          <SegmentedLoadingIndicator label="Loading payslips" />
          <span>Loading...</span>
        </main>
      }
    >
      <PayslipList />
    </Suspense>
  );
}