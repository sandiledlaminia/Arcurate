"use client";

import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import BusyLabel from "@/components/BusyLabel";
import { Avatar, Badge, Card, CardHeader, Field, buttonBack, buttonPrimary, buttonSmall } from "@/components/ui";
import type { Employee, PayItem } from "@/domain/employees/employee";
import { currencyStep, currencySymbol, formatMoney, parseMoney } from "@/domain/money/money";
import { findPayrollPack } from "@/domain/countries/packs";
import { useApiQuery, useMe, useRefreshApiData, useSetApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate } from "@/lib/calendar";
import JobAndSalary from "@/components/JobAndSalary";
import ScreenLoading from "@/components/ScreenLoading";

function describeKind(item: PayItem) {
  if (item.kind === "deduction") {
    return item.reducesTaxable ? "Deduction (reduces taxable pay)" : "Deduction (after tax)";
  }
  return item.taxable ? "Earning (taxable)" : "Earning (not taxable)";
}

// The real page content. It reads the address with useParams(),
// so it must live inside <Suspense> (see the wrapper at the bottom).
function EmployeeDetail() {
  const { empId } = useParams<{ empId: string }>();
  const path = `/employees/${empId}`;
  const { data: employee, error: loadError } = useApiQuery<Employee>(path);
  const { data: me } = useMe();
  const allowableHint = findPayrollPack(me?.company.countryCode)?.text.allowableDeductionHint
    ?? "when it is allowable under your country's tax rules";
  const setApiData = useSetApiData();
  const refreshApiData = useRefreshApiData();
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [type, setType] = useState("earning-taxable");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);

  // Both changes reply with the updated employee.
  function showUpdated(updated: Employee) {
    setApiData(path, updated);
    void refreshApiData("/employees"); // the list shows the number of pay items
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!employee) return;
    setError("");

    const amountMinor = parseMoney(amount, employee.currency);
    if (!amountMinor) {
      setError("Enter an amount greater than zero.");
      return;
    }

    setSaving(true);
    try {
      showUpdated(await api<Employee>(`${path}/pay-items`, "POST", {
        name,
        kind: type.startsWith("deduction") ? "deduction" : "earning",
        taxable: type === "earning-taxable",
        reducesTaxable: type === "deduction-allowable",
        amountMinor,
      }));
      setName("");
      setAmount("");
    } catch (err) {
      setError(errorMessage(err, "Could not add the pay item."));
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(item: PayItem) {
    setError("");
    try {
      showUpdated(await api<Employee>(`${path}/pay-items/${item.id}`, "DELETE"));
    } catch (err) {
      setError(errorMessage(err, "Could not remove the pay item."));
    }
  }

  if (!employee) {
    if (!loadError) return <ScreenLoading label="Loading employee details" />;
    return (
      <main className="flex items-center gap-3 text-sm text-muted">
        <span className="text-danger">{errorMessage(loadError, "Could not load employee details.")}</span>
      </main>
    );
  }

  const items = employee.payItems;
  const isOwn = me?.employee?.id === employee.id; // the server refuses changes to your own pay

  return (
    <main className="page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={employee.fullName} photoUrl={employee.photoUrl ?? undefined} size="lg" />
          <div>
            <h2 className="flex flex-wrap items-center gap-3 text-xl font-semibold">
              {employee.fullName}
              <Badge tone={employee.status === "active" ? "green" : "gray"}>{employee.status}</Badge>
            </h2>
            <p className="mt-1 text-sm text-muted">
              {employee.jobTitle} · Basic salary {formatMoney(employee.basicSalaryMinor, employee.currency)} · Joined {formatCalendarDate(employee.startDate)}
            </p>
          </div>
        </div>
        <Link href="/dashboard/employees" className={buttonBack}>← Back to employees</Link>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-2">
        <JobAndSalary employee={employee} isOwn={isOwn} />

        <Card flush>
          <CardHeader title="Allowances and deductions" note="Added to or taken off pay every month." />
          {isOwn ? (
            <p className="px-5 py-4 text-sm text-muted">This is your own pay. Someone else must change it.</p>
          ) : (
            <form onSubmit={handleAdd} className="grid items-end gap-4 px-5 py-4 sm:grid-cols-2">
              <Field label="Name">
                <input className="field" placeholder="e.g. Transport allowance" value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Type">
                <select className="field" value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="earning-taxable">Earning (taxable)</option>
                  <option value="earning-nontaxable">Earning (not taxable)</option>
                  <option value="deduction">Deduction (after tax)</option>
                  <option value="deduction-allowable">Deduction (reduces taxable pay)</option>
                </select>
              </Field>
              <Field label={`Monthly amount (${currencySymbol(employee.currency)})`}>
                <input
                  className="field"
                  type="number"
                  step={currencyStep(employee.currency)}
                  min={currencyStep(employee.currency)}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </Field>
              <button data-tip="pay-item" className={buttonPrimary} disabled={saving}><BusyLabel busy={saving} label="Adding">Add item</BusyLabel></button>
              <p className="text-xs text-muted sm:col-span-2">
                Choose &quot;reduces taxable pay&quot; only {allowableHint}. Benefits that are not cash are not supported: anything
                entered as an earning is paid out.
              </p>
              {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
            </form>
          )}
          {items.length === 0 ? (
            <p className="border-t border-line px-5 py-4 text-sm text-muted">No allowances or deductions yet.</p>
          ) : (
            <div className="overflow-x-auto border-t border-line">
              <table className="data-table">
                <thead><tr><th>Name</th><th>Type</th><th className="num">Amount</th><th><span className="sr-only">Remove</span></th></tr></thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="font-medium">{item.name}</td>
                      <td>{describeKind(item)}</td>
                      <td className="num">{formatMoney(item.amountMinor, employee.currency)}</td>
                      <td className="text-right">{!isOwn && <button type="button" onClick={() => handleRemove(item)} className={buttonSmall}>Remove</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}

// The file's default export. Next.js loads THIS as the page.
// Suspense shows the loading indicator while the address-dependent part is prepared.
export default function EmployeeDetailPage() {
  return (
    <Suspense
      fallback={
        <ScreenLoading label="Loading employee details" />
      }
    >
      <EmployeeDetail />
    </Suspense>
  );
}
