"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, Play, Plus } from "lucide-react";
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
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import {
  Avatar,
  Badge,
  Card,
  Field,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { calculatePayslip } from "@/lib/payroll/engine";
import type { PayItemLine } from "@/lib/payroll/types";
import {
  RATES_LABEL,
  periodsPerYear,
} from "@/lib/payroll/exampleRates";
import {
  parsePayrollSettings,
  serializePayrollSettings,
  type PayrollSettings,
} from "@/lib/payroll/settings";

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

  const totals = useMemo(() => rows.reduce(
    (t, { slip }) => ({
      basic: t.basic + slip.basicCents,
      allowances:
        t.allowances +
        slip.extraTaxableEarningsCents +
        slip.extraNonTaxableEarningsCents,
      gross: t.gross + slip.grossCents,
      taxable: t.taxable + slip.taxableCents,
      paye: t.paye + slip.payeCents,
      contribution: t.contribution + slip.employeeContributionCents,
      otherDeductions: t.otherDeductions + slip.otherDeductionsCents,
      net: t.net + slip.netCents,
      employerContribution:
        t.employerContribution + slip.employerContributionCents,
      employerCost: t.employerCost + slip.employerCostCents,
    }),
    {
      basic: 0,
      allowances: 0,
      gross: 0,
      taxable: 0,
      paye: 0,
      contribution: 0,
      otherDeductions: 0,
      net: 0,
      employerContribution: 0,
      employerCost: 0,
    }
  ), [rows]);

  const columns: {
    label: string;
    value: (slip: (typeof rows)[number]["slip"]) => number;
    total: number;
    strong?: boolean;
  }[] = [
    { label: "Basic", value: (s) => s.basicCents, total: totals.basic },
    {
      label: "Allowances",
      value: (s) => s.extraTaxableEarningsCents + s.extraNonTaxableEarningsCents,
      total: totals.allowances,
    },
    { label: "Gross", value: (s) => s.grossCents, total: totals.gross },
    { label: "Taxable", value: (s) => s.taxableCents, total: totals.taxable },
    { label: "PAYE", value: (s) => s.payeCents, total: totals.paye },
    {
      label: "Employee PF",
      value: (s) => s.employeeContributionCents,
      total: totals.contribution,
    },
    {
      label: "Other deductions",
      value: (s) => s.otherDeductionsCents,
      total: totals.otherDeductions,
    },
    { label: "Net pay", value: (s) => s.netCents, total: totals.net, strong: true },
    {
      label: "Employer cost",
      value: (s) => s.employerCostCents,
      total: totals.employerCost,
    },
  ];

  // Where each unit of gross pay goes.
  const breakdown = [
    { label: "Net pay", value: totals.net, color: "var(--ok)" },
    { label: "PAYE", value: totals.paye, color: "var(--danger)" },
    { label: "Employee PF", value: totals.contribution, color: "var(--accent)" },
    { label: "Other deductions", value: totals.otherDeductions, color: "var(--muted)" },
  ];

  function startNewPayroll() {
    const [year, month] = period.split("-").map(Number);
    const next = new Date(year, month, 1);
    setSelectedPeriod(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`
    );
    setMessage("");
    setError("");
  }

  function exportCsv() {
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const header = ["Employee", "Job title", ...columns.map((c) => c.label)];
    const lines = rows.map(({ emp, slip }) => [
      quote(emp.fullName),
      quote(emp.jobTitle),
      ...columns.map((c) => (c.value(slip) / 100).toFixed(2)),
    ]);
    lines.push([
      "Totals",
      "",
      ...columns.map((c) => (c.total / 100).toFixed(2)),
    ]);
    const csv = [header.map(quote), ...lines].map((l) => l.join(",")).join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `payroll-${period}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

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
    <main>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Pay period">
            <input
              id="period"
              type="month"
              className="border border-line bg-surface p-2"
              value={period}
              onChange={(e) => {
                setSelectedPeriod(e.target.value);
                setMessage("");
              }}
            />
          </Field>
          <div className="pb-2">
            <Badge tone={alreadyRun ? "green" : "gray"}>
              {alreadyRun ? "Finalized" : "Draft"}
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {alreadyRun && period && (
            <Link href={`/dashboard/payroll/${period}`} className={buttonSecondary}>
              View payslips
            </Link>
          )}
          <button
            type="button"
            onClick={exportCsv}
            disabled={rows.length === 0}
            className={buttonSecondary}
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
          {alreadyRun ? (
            <button type="button" onClick={startNewPayroll} className={buttonPrimary}>
              <Plus size={16} aria-hidden="true" />
              New payroll
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinalize}
              disabled={
                saving ||
                rows.length === 0 ||
                !period ||
                !payrollSettings ||
                Boolean(payrollSettingsError)
              }
              className={buttonPrimary}
            >
              {saving ? (
                <SegmentedLoadingIndicator label="Running payroll" segmentSize={3} />
              ) : (
                <>
                  <Play size={16} aria-hidden="true" />
                  Run Payroll
                </>
              )}
            </button>
          )}
        </div>
      </div>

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
      {error && <p className="mb-4 text-sm text-danger">{error}</p>}
      {message && <p className="mb-4 text-sm text-ok">{message}</p>}
      {alreadyRun && !message && (
        <p className="mb-4 text-sm text-muted">
          Payroll for {period} has already been finalized. It cannot be changed.
        </p>
      )}

      {rows.length > 0 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ["Employees", String(rows.length)],
            ["Gross pay", `E ${formatMoney(totals.gross)}`],
            [
              "Total deductions",
              `E ${formatMoney(totals.paye + totals.contribution + totals.otherDeductions)}`,
            ],
            ["Net pay", `E ${formatMoney(totals.net)}`],
            ["Employer cost", `E ${formatMoney(totals.employerCost)}`],
          ].map(([label, value]) => (
            <Card key={label} className="!p-4">
              <p className="text-sm text-muted">{label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="ui-panel min-w-0 overflow-x-auto border border-line bg-surface">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <thead>
              <tr className="bg-hover text-xs uppercase tracking-wide text-muted">
                <th className="sticky left-0 bg-surface px-4 py-3 font-medium">Employee</th>
                {columns.map((c) => (
                  <th key={c.label} className="whitespace-nowrap px-4 py-3 text-right font-medium">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map(({ emp, slip }) => (
                <tr key={emp.id} className="border-t border-line hover:bg-hover">
                  <td className="sticky left-0 bg-surface px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={emp.fullName} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{emp.fullName}</p>
                        <p className="truncate text-xs text-muted">{emp.jobTitle}</p>
                      </div>
                    </div>
                  </td>
                  {columns.map((c) => (
                    <td
                      key={c.label}
                      className={`whitespace-nowrap px-4 py-3 text-right ${
                        c.strong ? "font-semibold" : ""
                      }`}
                    >
                      {formatMoney(c.value(slip))}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && payrollSettings && (
                <tr>
                  <td colSpan={columns.length + 1} className="px-4 py-8 text-center text-muted">
                    No active employees. Add some on the employees page first.
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="tabular-nums">
                <tr className="border-t-2 border-line bg-hover font-semibold">
                  <td className="sticky left-0 bg-surface px-4 py-3">Totals</td>
                  {columns.map((c) => (
                    <td key={c.label} className="whitespace-nowrap px-4 py-3 text-right">
                      {formatMoney(c.total)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold">Where gross pay goes</h2>
            {totals.gross > 0 ? (
              <>
                <div className="mt-4 flex h-3 overflow-hidden bg-hover">
                  {breakdown.map((part) => (
                    <div
                      key={part.label}
                      title={part.label}
                      style={{
                        width: `${(part.value / totals.gross) * 100}%`,
                        background: part.color,
                      }}
                    />
                  ))}
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {breakdown.map((part) => (
                    <li key={part.label} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-muted">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5"
                          style={{ background: part.color }}
                        />
                        {part.label}
                      </span>
                      <span className="tabular-nums">
                        {formatMoney(part.value)}
                        <span className="ml-2 text-xs text-muted">
                          {((part.value / totals.gross) * 100).toFixed(1)}%
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">No payroll figures yet.</p>
            )}
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Employer obligations</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Gross pay</dt>
                <dd className="tabular-nums">{formatMoney(totals.gross)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Employer PF</dt>
                <dd className="tabular-nums">{formatMoney(totals.employerContribution)}</dd>
              </div>
              <div className="flex justify-between gap-3 pt-2 font-semibold">
                <dt>Total employer cost</dt>
                <dd className="tabular-nums">{formatMoney(totals.employerCost)}</dd>
              </div>
            </dl>
          </Card>

          <div
            role="note"
            className="rounded border border-yellow-400 bg-yellow-50 p-4 text-sm text-yellow-900"
          >
            Payroll estimates use editable ERS-based tax assumptions and the 2026
            ENPF ceiling by default. Confirm the rates for the selected period,
            contribution base, eligibility and individual reliefs with ERS and ENPF
            before real pay. Non-cash benefits and special cases are not fully supported.{" "}
            <Link href="/dashboard/settings" className="font-medium underline">
              Review payroll assumptions
            </Link>
          </div>
          {legacyPayrollSettings && (
            <p role="status" className="border border-line bg-surface p-3 text-sm">
              Previous three-band example settings have been replaced in this preview
              by the new defaults. Review and save them in payroll assumptions to
              persist the replacement.
            </p>
          )}
          {period && !period.startsWith("2026-") && (
            <p role="status" className="border border-line bg-surface p-3 text-sm">
              The default ENPF ceiling applies to 2026. Settings are not automatically
              effective-dated; verify the ceiling and PAYE rates for {period} before
              running payroll.
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
