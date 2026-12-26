"use client";

import { useState } from "react";
import BusyLabel from "@/components/BusyLabel";
import type { Employee } from "@/domain/employees/employee";
import type { EmploymentTerms } from "@/domain/employees/terms";
import { currencyStep, currencySymbol, formatMoney, parseMoney } from "@/domain/money/money";
import { Card, CardHeader, Field, buttonPrimary } from "@/components/ui";
import { useApiQuery, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate } from "@/lib/calendar";

// Changes a job title or salary from a date, and shows earlier ones. For your
// own record it only shows them.
export default function JobAndSalary({ employee, isOwn }: { employee: Employee; isOwn: boolean }) {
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
      setMessage(`Saved. The change applies from ${formatCalendarDate(validFrom)}.`);
      setValidFrom("");
      setSalary("");
    } catch (err) {
      setError(errorMessage(err, "Could not save the change."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card flush>
      <CardHeader title="Job and salary" note="Record a raise or a new job title from a date." />
      {isOwn ? (
        <p className="px-5 py-4 text-sm text-muted">This is your own pay. Someone else must change it.</p>
      ) : (
        <form onSubmit={save} className="grid items-end gap-4 px-5 py-4 sm:grid-cols-2">
          <Field label="Job title">
            <input className="field" maxLength={200} value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} required />
          </Field>
          <Field label={`New monthly basic salary (${currencySymbol(employee.currency)})`}>
            <input className="field" type="number" min="0" step={currencyStep(employee.currency)} value={salary} onChange={(event) => setSalary(event.target.value)} required />
          </Field>
          <Field label="Applies from">
            <input className="field" type="date" min={employee.startDate} value={validFrom} onChange={(event) => setValidFrom(event.target.value)} required />
          </Field>
          <button data-tip="pay-salary" className={buttonPrimary} disabled={saving}><BusyLabel busy={saving} label="Saving">Save change</BusyLabel></button>
          <p className="text-xs text-muted sm:col-span-2">
            Payroll uses the salary on the last day of the month, for the whole month. Finalized payslips never change. To correct
            a mistake, save again with the same date.
          </p>
          {error && <p role="alert" className="text-sm text-danger sm:col-span-2">{error}</p>}
          {message && <p role="status" className="text-sm text-[var(--ok)] sm:col-span-2">{message}</p>}
        </form>
      )}
      {loadError && !data && <p role="alert" className="px-5 pb-4 text-sm text-danger">{errorMessage(loadError, "Could not load the history.")}</p>}
      {data && data.terms.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="data-table">
            <thead><tr><th>From</th><th>Job title</th><th className="num">Basic salary</th></tr></thead>
            <tbody>
              {data.terms.map((entry) => (
                <tr key={entry.validFrom}>
                  <td className="whitespace-nowrap">{formatCalendarDate(entry.validFrom)}</td>
                  <td>{entry.jobTitle}</td>
                  <td className="num">{formatMoney(entry.basicSalaryMinor, entry.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
