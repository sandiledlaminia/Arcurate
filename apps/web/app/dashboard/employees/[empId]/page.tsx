"use client";

import { Suspense, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Avatar, buttonBack } from "@/components/ui";
import type { Employee, PayItem } from "@/domain/employees/employee";
import { currencyStep, currencySymbol, formatMoney, parseMoney } from "@/domain/money/money";
import { findPayrollPack } from "@/domain/countries/packs";
import { useApiQuery, useMe, useRefreshApiData, useSetApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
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
        <span className="text-red-600">{errorMessage(loadError, "Could not load employee details.")}</span>
      </main>
    );
  }

  const items = employee.payItems;

  return (
    <main className="max-w-2xl">
      <Link href="/dashboard/employees" className={buttonBack}>
        ← Back to employees
      </Link>
      <div className="mb-6 mt-4 flex items-center gap-4">
        <Avatar
          name={employee.fullName}
          photoUrl={employee.photoUrl ?? undefined}
          size="lg"
        />
        <div>
          <h2 className="text-2xl font-bold">{employee.fullName}</h2>
          <p className="text-sm text-gray-600">
            {employee.jobTitle} · Basic salary {formatMoney(employee.basicSalaryMinor, employee.currency)}
          </p>
        </div>
      </div>

      <JobAndSalary employee={employee} />

      <h2 className="mb-3 text-lg font-semibold">Allowances and deductions</h2>
      <p className="mb-4 text-sm text-gray-600">
        These apply every month. Mark a deduction as reducing taxable pay only {allowableHint}. All deductions reduce net pay.
        Non-cash benefits are not supported: earnings entered here increase
        cash pay.
      </p>

      <form onSubmit={handleAdd} className="mb-6 grid gap-3 sm:grid-cols-2">
        <input
          className="rounded border p-2"
          placeholder="Name (e.g. Transport allowance)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <select
          className="rounded border p-2"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="earning-taxable">Earning (taxable)</option>
          <option value="earning-nontaxable">Earning (not taxable)</option>
          <option value="deduction">Deduction (after tax)</option>
          <option value="deduction-allowable">Deduction (reduces taxable pay)</option>
        </select>
        <input
          className="rounded border p-2"
          type="number"
          step={currencyStep(employee.currency)}
          min={currencyStep(employee.currency)}
          placeholder={`Monthly amount (${currencySymbol(employee.currency)})`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        <button
          className="rounded bg-black p-2 text-white disabled:opacity-50"
          disabled={saving}
        >
          {saving ? (
            <SegmentedLoadingIndicator label="Saving employee pay item" segmentSize={3} />
          ) : (
            "Add item"
          )}
        </button>
      </form>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-2">Name</th>
            <th>Type</th>
            <th className="text-right">Amount</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b">
              <td className="py-2">{item.name}</td>
              <td>{describeKind(item)}</td>
              <td className="text-right">{formatMoney(item.amountMinor, employee.currency)}</td>
              <td className="text-right">
                <button
                  onClick={() => handleRemove(item)}
                  className="text-red-600 underline"
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={4} className="py-4 text-gray-500">
                No allowances or deductions yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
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