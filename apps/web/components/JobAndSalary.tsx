"use client";

import { useState } from "react";
import type { Employee } from "@/domain/employees/employee";
import type { EmploymentTerms } from "@/domain/employees/terms";
import { currencyStep, currencySymbol, formatMoney, parseMoney } from "@/domain/money/money";
import { Field, buttonPrimary } from "@/components/ui";
import { useApiQuery, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";

// Changes a job title or salary from a date, and shows earlier ones.
export default function JobAndSalary({ employee }: { employee: Employee }) {
  const path = `/employees/${employee.id}/terms`;
  const { data, error: loadError } = useApiQuery<{ terms: EmploymentTerms[] }>(path);
  const refreshApiData = useRefreshApiData();
  const [validFrom, setValidFrom] = useState("");
  const [jobTitle, setJobTitle] = useState(employee.jobTitle);
  const [salary, setSalary] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const basicSalaryMinor = parseMoney(salary, employee.currency);
    if (basicSalaryMinor === null) {
      setError("Enter a valid salary.");
      return;
    }
    setSaving(true);
    try {
      await api(path, "POST", { validFrom, jobTitle, basicSalaryMinor });
      await refreshApiData("/employees");
      setMessage(`Saved. The change applies from ${validFrom}.`);
      setValidFrom("");
      setSalary("");
    } catch (err) {
      setError(errorMessage(err, "Could not save the change."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mb-10">
      <h2 className="mb-3 text-lg font-semibold">Job and salary</h2>
      <p className="mb-4 text-sm text-gray-600">
        Payroll uses the salary in force on the last day of the month, for the whole month. Finalized payslips never
        change. To correct a mistake, save again with the same date.
      </p>
      <form onSubmit={save} className="mb-4 grid items-end gap-3 sm:grid-cols-2">
        <Field label="Applies from">
          <input className="field" type="date" min={employee.startDate} value={validFrom} onChange={(event) => setValidFrom(event.target.value)} required />
        </Field>
        <Field label="Job title">
          <input className="field" maxLength={200} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} required />
        </Field>
        <Field label={`New monthly basic salary (${currencySymbol(employee.currency)})`}>
          <input className="field" type="number" min="0" step={currencyStep(employee.currency)} value={salary} onChange={(event) => setSalary(event.target.value)} required />
        </Field>
        <button className={buttonPrimary} disabled={saving}>{saving ? "Saving..." : "Save change"}</button>
      </form>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {message && <p role="status" className="mb-3 text-sm">{message}</p>}
      {loadError && !data && <p role="alert" className="text-sm text-danger">{errorMessage(loadError, "Could not load the history.")}</p>}
      <ul className="divide-y divide-line text-sm">
        {data?.terms.map((entry) => (
          <li key={entry.validFrom} className="flex flex-wrap justify-between gap-3 py-2">
            <span>From {entry.validFrom} · {entry.jobTitle}</span>
            <span>{formatMoney(entry.basicSalaryMinor, entry.currency)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
