"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { buttonBack } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { calculatePayslip } from "@/domain/payroll/engine";
import type { PayItemLine } from "@/domain/payroll/types";
import {
  RATES_LABEL,
  periodsPerYear,
} from "@/domain/payroll/exampleRates";
import {
  parsePayrollSettings,
  serializePayrollSettings,
  type PayrollSettings,
} from "@/domain/payroll/settings";

type Employee = {
  id: string;
  fullName: string;
  jobTitle: string;
  idNumber?: string;
  dateOfBirth?: string;
  taxNumber?: string;
  paypoint?: string;
  startDate?: string;
  grade?: string;
  costCentre?: string;
  basicSalaryCents: number;
  status: string;
  payItems?: PayItemLine[];
};

function subscribeToPeriodChange(onStoreChange: () => void) {
  const interval = window.setInterval(onStoreChange, 60_000);
  return () => window.clearInterval(interval);
}

function getCurrentPeriod() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getServerPeriod() {
  return "";
}

function formatMoney(cents: number) {
  return (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function PayrollPage() {
  const router = useRouter();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const currentPeriod = useSyncExternalStore(
    subscribeToPeriodChange,
    getCurrentPeriod,
    getServerPeriod
  );
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const period = selectedPeriod ?? currentPeriod;
  const [payRunStatus, setPayRunStatus] = useState<{
    tenantId: string;
    period: string;
    alreadyRun: boolean;
  } | null>(null);
  const alreadyRun =
    payRunStatus?.tenantId === tenantId &&
    payRunStatus.period === period &&
    payRunStatus.alreadyRun;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [payrollSettings, setPayrollSettings] =
    useState<PayrollSettings | null>(null);
  const [payrollSettingsError, setPayrollSettingsError] = useState("");
  const [legacyPayrollSettings, setLegacyPayrollSettings] = useState(false);

  // 1. Check login, find the company, and listen to its employees.
  useEffect(() => {
    let unsubscribeList: (() => void) | null = null;
    let unsubscribeSettings: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeList) unsubscribeList();
      if (unsubscribeSettings) unsubscribeSettings();
      setPayrollSettings(null);
      setPayrollSettingsError("");
      setLegacyPayrollSettings(false);
      setEmployees([]);
      if (!user) {
        router.push("/login");
        return;
      }
      setUid(user.uid);
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const tid = userSnap.data()?.tenantId;
        if (!tid) throw new Error("No company found for this account.");
        setTenantId(tid);

        const q = query(
          collection(db, "tenants", tid, "employees"),
          orderBy("fullName")
        );
        unsubscribeList = onSnapshot(
          q,
          (snap) =>
            setEmployees(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<Employee, "id">),
              }))
            ),
          (err) => setError(err.message)
        );
        unsubscribeSettings = onSnapshot(
          doc(db, "tenants", tid, "settings", "payroll"),
          (snapshot) => {
            try {
              const savedSettings = snapshot.exists() ? snapshot.data() : null;
              setPayrollSettings(
                parsePayrollSettings(savedSettings)
              );
              setLegacyPayrollSettings(savedSettings?.schemaVersion === 1);
              setPayrollSettingsError("");
            } catch (error) {
              setPayrollSettings(null);
              setPayrollSettingsError(
                error instanceof Error
                  ? error.message
                  : "Could not read the payroll settings."
              );
            }
          },
          (err) => {
            setPayrollSettings(null);
            setPayrollSettingsError(err.message);
          }
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not load payroll data."
        );
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeList) unsubscribeList();
      if (unsubscribeSettings) unsubscribeSettings();
    };
  }, [router]);

  // 2. Whenever the month changes, check whether that month was already run.
  useEffect(() => {
    if (!tenantId || !period) return;
    getDoc(doc(db, "tenants", tenantId, "payRuns", period))
      .then((snap) =>
        setPayRunStatus({ tenantId, period, alreadyRun: snap.exists() })
      )
      .catch((err: unknown) =>
        setError(
          err instanceof Error ? err.message : "Could not check payroll status."
        )
      );
  }, [tenantId, period]);

  // 3. Calculate a payslip for every active employee.
  const rows = useMemo(
    () =>
      payrollSettings
        ? employees
            .filter((e) => e.status === "active")
            .map((emp) => ({
              emp,
              slip: calculatePayslip({
                basicCents: emp.basicSalaryCents,
                items: (emp.payItems ?? []).filter(
                  (item) =>
                    Number.isInteger(item.amountCents) && item.amountCents >= 0
                ),
                periodsPerYear,
                paye: payrollSettings.paye,
                employeeContribution: payrollSettings.employeeContribution,
                employerContribution: payrollSettings.employerContribution,
                contributionReducesTaxable:
                  payrollSettings.contributionReducesTaxable,
                contributionBase: payrollSettings.contributionBase,
              }),
            }))
        : [],
    [employees, payrollSettings]
  );

  const totals = rows.reduce(
    (t, { slip }) => ({
      gross: t.gross + slip.grossCents,
      paye: t.paye + slip.payeCents,
      contribution: t.contribution + slip.employeeContributionCents,
      net: t.net + slip.netCents,
      employerCost: t.employerCost + slip.employerCostCents,
    }),
    { gross: 0, paye: 0, contribution: 0, net: 0, employerCost: 0 }
  );

  // 4. Save the run permanently.
  async function handleFinalize() {
    if (!tenantId || !uid || !payrollSettings || rows.length === 0) return;
    if (rows.length > 400) {
      setError("Too many employees for one save. This needs batching.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const batch = writeBatch(db);

      batch.set(doc(db, "tenants", tenantId, "payRuns", period), {
        period,
        status: "finalized",
        ratesVersion: RATES_LABEL,
        calculationSettings: serializePayrollSettings(payrollSettings),
        employeeCount: rows.length,
        totalGrossCents: totals.gross,
        totalPayeCents: totals.paye,
        totalEmployeeContributionCents: totals.contribution,
        totalNetCents: totals.net,
        totalEmployerCostCents: totals.employerCost,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      for (const { emp, slip } of rows) {
        batch.set(
          doc(db, "tenants", tenantId, "payRuns", period, "payslips", emp.id),
          {
            employeeId: emp.id,
            tenantId,
            period,
            fullName: emp.fullName,
            jobTitle: emp.jobTitle,
            ...(emp.idNumber ? { idNumber: emp.idNumber } : {}),
            ...(emp.dateOfBirth ? { dateOfBirth: emp.dateOfBirth } : {}),
            ...(emp.taxNumber ? { taxNumber: emp.taxNumber } : {}),
            ...(emp.paypoint ? { paypoint: emp.paypoint } : {}),
            ...(emp.startDate ? { startDate: emp.startDate } : {}),
            ...(emp.grade ? { grade: emp.grade } : {}),
            ...(emp.costCentre ? { costCentre: emp.costCentre } : {}),
            ...slip,
            ratesVersion: RATES_LABEL,
            createdAt: serverTimestamp(),
          }
        );
      }

      await batch.commit();
      setPayRunStatus({ tenantId, period, alreadyRun: true });
      setMessage(`Payroll for ${period} was finalized and saved.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not finalize payroll.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="max-w-5xl">
      <Link href="/dashboard" className={buttonBack}>
        ← Back to dashboard
      </Link>
      <div className="mb-6 rounded border border-yellow-400 bg-yellow-50 p-3 text-sm">
        Payroll estimates use editable ERS-based tax assumptions and the 2026
        ENPF ceiling by default. Confirm the rates for the selected period,
        contribution base, eligibility and individual reliefs with ERS and ENPF
        before real pay. Non-cash benefits and special cases are not fully supported.{" "}
        <Link href="/dashboard/settings" className="underline">
          Review payroll assumptions
        </Link>
      </div>
      {legacyPayrollSettings && (
        <p role="status" className="mb-4 border border-line p-3 text-sm">
          Previous three-band example settings have been replaced in this preview
          by the new defaults. Review and save them in payroll assumptions to
          persist the replacement.
        </p>
      )}
      {period && !period.startsWith("2026-") && (
        <p role="status" className="mb-4 border border-line p-3 text-sm">
          The default ENPF ceiling applies to 2026. Settings are not automatically
          effective-dated; verify the ceiling and PAYE rates for {period} before
          running payroll.
        </p>
      )}
      {payrollSettingsError && (
        <p role="alert" className="mb-4 text-sm text-danger">
          Payroll settings could not be used: {payrollSettingsError}
        </p>
      )}
      {!payrollSettings && !payrollSettingsError && (
        <div className="mb-4 flex justify-center py-4">
          <SegmentedLoadingIndicator label="Loading payroll assumptions" segmentSize={6} />
        </div>
      )}

      <div className="mb-6 flex items-center gap-3">
        <label htmlFor="period" className="text-sm">
          Pay period
        </label>
        <input
          id="period"
          type="month"
          className="rounded border p-2"
          value={period}
          onChange={(e) => {
            setSelectedPeriod(e.target.value);
            setMessage("");
          }}
        />
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      {message && <p className="mb-4 text-sm text-green-700">{message}</p>}
      {alreadyRun && !message && (
        <p className="mb-4 text-sm text-gray-700">
          Payroll for {period} has already been finalized. It cannot be changed.
        </p>
      )}

            {alreadyRun && period && (
        <p className="mb-4 text-sm">
          <Link href={`/dashboard/payroll/${period}`} className="underline">
            View payslips for {period} →
          </Link>
        </p>
      )}

      <table className="mb-6 w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-2">Employee</th>
            <th className="text-right">Gross</th>
            <th className="text-right">PAYE</th>
            <th className="text-right">Contribution</th>
            <th className="text-right">Net pay</th>
            <th className="text-right">Employer cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ emp, slip }) => (
            <tr key={emp.id} className="border-b">
              <td className="py-2">{emp.fullName}</td>
              <td className="text-right">{formatMoney(slip.grossCents)}</td>
              <td className="text-right">{formatMoney(slip.payeCents)}</td>
              <td className="text-right">
                {formatMoney(slip.employeeContributionCents)}
              </td>
              <td className="text-right">{formatMoney(slip.netCents)}</td>
              <td className="text-right">{formatMoney(slip.employerCostCents)}</td>
            </tr>
          ))}
          {rows.length === 0 && payrollSettings && (
            <tr>
              <td colSpan={6} className="py-4 text-gray-500">
                No active employees. Add some on the employees page first.
              </td>
            </tr>
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="font-bold">
              <td className="py-2">Totals</td>
              <td className="text-right">{formatMoney(totals.gross)}</td>
              <td className="text-right">{formatMoney(totals.paye)}</td>
              <td className="text-right">{formatMoney(totals.contribution)}</td>
              <td className="text-right">{formatMoney(totals.net)}</td>
              <td className="text-right">{formatMoney(totals.employerCost)}</td>
            </tr>
          </tfoot>
        )}
      </table>

      <button
        onClick={handleFinalize}
        disabled={
          saving ||
          alreadyRun ||
          rows.length === 0 ||
          !period ||
          !payrollSettings ||
          Boolean(payrollSettingsError)
        }
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
      >
        {saving ? (
          <SegmentedLoadingIndicator label="Finalizing payroll" segmentSize={3} />
        ) : (
          "Finalize payroll"
        )}
      </button>
    </main>
  );
}