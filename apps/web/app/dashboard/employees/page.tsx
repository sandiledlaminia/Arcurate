"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Avatar, Badge, Card, Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import LeavingControls from "@/components/LeavingControls";

import type { Employee } from "@/domain/employees/employee";
import { currencyStep, currencySymbol, formatMoney, parseMoney } from "@/domain/money/money";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { findProblem, uploadFile } from "@/lib/upload";

const NO_EMPLOYEES: Employee[] = [];

// startDate is saved as text like "2026-02-01". We split it ourselves
// instead of using new Date("2026-02-01"), which reads it as UTC and
// can show the previous day.
function formatDate(text: string) {
  const [year, month, day] = text.split("-").map(Number);
  if (!year || !month || !day) return text;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// One label-and-value line in the detail panel.
function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

export default function EmployeesPage() {
  const { data: me } = useMe();
  const currency = me?.company.currency ?? null;
  const { data, error: loadError } = useApiQuery<{ employees: Employee[] }>("/employees");
  const employees = data?.employees ?? NO_EMPLOYEES;
  const refreshApiData = useRefreshApiData();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [actionError, setError] = useState("");
  const error = actionError || (loadError ? errorMessage(loadError, "Could not load employees.") : "");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [salary, setSalary] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  // Set when the employee was saved but the photo was not, so that saving again
  // does not add the person twice.
  const [savedEmployee, setSavedEmployee] = useState<Employee | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [emailDrafts, setEmailDrafts] = useState<Record<string, string>>({});
  const [emailSaving, setEmailSaving] = useState(false);
  const [accessMessage, setAccessMessage] = useState("");

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    const problem = file && findProblem("profile_photo", file);
    if (problem) {
      setError(problem);
      event.currentTarget.value = "";
      return;
    }

    setError("");
    setPhotoFile(file);
    setPhotoPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  function clearForm() {
    setSavedEmployee(null);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
    setFullName("");
    setEmail("");
    setIdNumber("");
    setJobTitle("");
    setStartDate("");
    setSalary("");
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!currency) return;
    setError("");

    const basicSalaryMinor = parseMoney(salary, currency);
    if (basicSalaryMinor === null) {
      setError("Enter a valid salary.");
      return;
    }

    setSaving(true);
    // The other fields are locked once the employee is saved.
    let employee = savedEmployee;
    try {
      employee ??= await api<Employee>("/employees", "POST", {
        fullName,
        email,
        idNumber,
        jobTitle,
        startDate,
        basicSalaryMinor,
      });
      setSavedEmployee(employee);
      // A photo needs an employee to belong to, so it comes second.
      if (photoFile) await uploadFile("profile_photo", photoFile, employee.id);
      clearForm();
      setShowForm(false);
      setSelectedId(employee.id);
    } catch (err) {
      const reason = errorMessage(err, "Could not add employee.");
      setError(employee
        ? `The employee was saved, but the photo was not. ${reason} Save again to retry the photo, or close the form to finish without it.`
        : reason);
    } finally {
      await refreshApiData("/employees");
      setSaving(false);
    }
  }

  async function handleSaveEmail(employee: Employee) {
    setError("");
    setAccessMessage("");
    setEmailSaving(true);
    try {
      await api(`/employees/${employee.id}`, "PATCH", {
        email: emailDrafts[employee.id] ?? employee.email ?? "",
      });
      await refreshApiData("/employees");
      // Forget the typed text, so the field shows the saved address again.
      setEmailDrafts((drafts) => {
        const others = { ...drafts };
        delete others[employee.id];
        return others;
      });
      setAccessMessage("Work email saved.");
    } catch (err) {
      setError(errorMessage(err, "Could not save the work email."));
    } finally {
      setEmailSaving(false);
    }
  }

  async function handleCopyActivationLink(employee: Employee) {
    // The link names only the employee. The server finds the company.
    const url = new URL("/activate", window.location.origin);
    url.searchParams.set("employeeId", employee.id);
    try {
      await navigator.clipboard.writeText(url.toString());
      setError("");
      setAccessMessage(`Activation link copied for ${employee.email}.`);
    } catch (err) {
      setAccessMessage("");
      setError(
        err instanceof Error
          ? `Could not copy the activation link: ${err.message}`
          : "Could not copy the activation link."
      );
    }
  }

  // Returns whether it was saved, so the form knows when to close.
  async function handleLeaving(employee: Employee, change: { status?: "active" | "inactive"; leavingDate?: string | null }) {
    setError("");
    setStatusSaving(true);
    try {
      await api(`/employees/${employee.id}`, "PATCH", change);
      await refreshApiData("/employees");
      return true;
    } catch (err) {
      setError(errorMessage(err, "Could not update the employee."));
      return false;
    } finally {
      setStatusSaving(false);
    }
  }

  async function handleEmailActivation(employee: Employee) {
    setError("");
    setAccessMessage("");
    setEmailSaving(true);
    try {
      const { sentTo } = await api<{ sentTo: string }>(`/employees/${employee.id}/activation-email`, "POST");
      setAccessMessage(`Activation link sent to ${sentTo}.`);
    } catch (err) {
      setError(errorMessage(err, "Could not send the activation link."));
    } finally {
      setEmailSaving(false);
    }
  }

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return employees.filter((emp) =>
      `${emp.fullName} ${emp.jobTitle}`.toLowerCase().includes(term)
    );
  }, [employees, search]);
  const selected = useMemo(
    () => employees.find((emp) => emp.id === selectedId) ?? null,
    [employees, selectedId]
  );
  const selectedEmail = selected
    ? emailDrafts[selected.id] ?? selected.email ?? ""
    : "";

  return (
    <main className="max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{employees.length} in total</p>
        </div>
        <button
          disabled={saving}
          onClick={() => {
            // The employee is already saved, so closing means "no photo".
            if (showForm && savedEmployee) {
              clearForm();
              setError("");
            }
            setShowForm(!showForm);
          }}
          className={buttonPrimary}
        >
          <Plus size={18} />
          {showForm ? "Close form" : "Add employee"}
        </button>
      </div>

      {error && <p className="mb-4 text-sm text-danger">{error}</p>}

      {showForm && (
        <Card className="mb-6">
          <h2 className="mb-4 text-lg font-semibold">New employee</h2>
          <form onSubmit={handleAdd} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <input
                className="field"
                placeholder="e.g. Thandi Dlamini"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={savedEmployee !== null}
                required
              />
            </Field>
            <Field label="Work email">
              <input
                className="field"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={savedEmployee !== null}
                required
              />
            </Field>
            <Field label="ID number">
              <input
                className="field"
                placeholder="National ID number"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
                disabled={savedEmployee !== null}
                required
              />
            </Field>
            <Field label="Job title">
              <input
                className="field"
                placeholder="e.g. Accountant"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                disabled={savedEmployee !== null}
                required
              />
            </Field>
            <Field label="Start date">
              <input
                className="field"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={savedEmployee !== null}
                required
              />
            </Field>
            <Field
              label="Profile photo"
              hint="JPEG, PNG, GIF, or WebP up to 5 MB"
            >
              <input
                ref={photoInputRef}
                className="field"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={handlePhotoChange}
              />
              {photoFile && (
                <div className="mt-3 flex items-center gap-3 text-sm text-muted">
                  <Avatar
                    name={fullName || "New employee"}
                    photoUrl={photoPreviewUrl ?? undefined}
                  />
                  <span className="truncate">{photoFile.name}</span>
                  <button
                    type="button"
                    className="ml-auto shrink-0 underline hover-tint"
                    onClick={() => {
                      setPhotoFile(null);
                      setPhotoPreviewUrl(null);
                      if (photoInputRef.current) photoInputRef.current.value = "";
                    }}
                  >
                    Remove photo
                  </button>
                </div>
              )}
            </Field>
            <Field label={`Monthly basic salary${currency ? ` (${currencySymbol(currency)})` : ""}`} hint="Before tax and deductions">
              <input
                className="field"
                type="number"
                step={currency ? currencyStep(currency) : "0.01"}
                min="0"
                placeholder="0.00"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                disabled={savedEmployee !== null}
                required
              />
            </Field>
            <div className="flex items-end">
              <button
                className={`${buttonPrimary} w-full`}
                disabled={saving || !currency}
              >
                {saving ? (
                  <SegmentedLoadingIndicator label="Saving employee" segmentSize={3} />
                ) : (
                  "Save employee"
                )}
              </button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <div className="relative mb-4">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
              <Search size={16} />
            </span>
            <input
              className="field field-with-icon"
              placeholder="Search by name or job title"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-3 font-medium">Employee</th>
                  <th className="font-medium">Position</th>
                  <th className="font-medium">Joined</th>
                  <th className="font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((emp) => (
                  <tr
                    key={emp.id}
                    onClick={() => {
                      setSelectedId(emp.id);
                      setAccessMessage("");
                    }}
                    className={`cursor-pointer border-b border-line hover-tint ${
                      emp.id === selectedId ? "bg-tint" : ""
                    }`}
                  >
                    <td className="py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={emp.fullName} photoUrl={emp.photoUrl ?? undefined} />
                        <span className="font-medium">{emp.fullName}</span>
                      </div>
                    </td>
                    <td>{emp.jobTitle}</td>
                    <td>{formatDate(emp.startDate)}</td>
                    <td>
                      <Badge tone={emp.status === "active" ? "green" : "gray"}>
                        {emp.status === "active" ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-muted">
                      {employees.length === 0
                        ? "No employees yet. Use Add employee to create the first one."
                        : "No employees match your search."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="self-start lg:sticky lg:top-6">
          <Card>
            {selected ? (
              <>
                <div className="mb-5 flex flex-col items-center border-b border-line pb-5 text-center">
                  <Avatar
                    name={selected.fullName}
                    photoUrl={selected.photoUrl ?? undefined}
                    size="lg"
                  />
                  <h2 className="mt-3 text-xl font-semibold">{selected.fullName}</h2>
                  <p className="text-sm text-muted">{selected.jobTitle}</p>
                </div>

                <div className="space-y-3 text-sm">
                  <DetailRow label="ID number" value={selected.idNumber} />
                  <DetailRow label="Joined" value={formatDate(selected.startDate)} />
                  <DetailRow
                    label="Basic salary"
                    value={formatMoney(selected.basicSalaryMinor, selected.currency)}
                  />
                  <DetailRow
                    label="Pay items"
                    value={selected.payItems.length}
                  />
                  <DetailRow
                    label="Status"
                    value={
                      <Badge tone={selected.status === "active" ? "green" : "gray"}>
                        {selected.status === "active" ? "Active" : "Inactive"}
                      </Badge>
                    }
                  />
                </div>

                <div className="mt-5 border-t border-line pt-5">
                  <Field
                    label="Work email"
                    hint="The employee uses this verified email to activate their portal account."
                  >
                    <input
                      className="field"
                      type="email"
                      value={selectedEmail}
                      onChange={(event) =>
                        {
                          setAccessMessage("");
                          setEmailDrafts((drafts) => ({
                            ...drafts,
                            [selected.id]: event.target.value,
                          }));
                        }
                      }
                      required
                    />
                  </Field>
                  <button
                    type="button"
                    className={`${buttonSecondary} mt-3 w-full`}
                    onClick={() => handleSaveEmail(selected)}
                    disabled={
                      emailSaving ||
                      !selectedEmail.trim() ||
                      Boolean(
                        selected.email &&
                          selectedEmail.trim().toLowerCase() ===
                            selected.email.toLowerCase()
                      )
                    }
                  >
                    {emailSaving ? (
                      <SegmentedLoadingIndicator label="Saving work email" segmentSize={3} />
                    ) : (
                      "Save work email"
                    )}
                  </button>
                  {selected.email && selected.status === "active" && (
                    <button
                      type="button"
                      className={`${buttonSecondary} mt-2 w-full`}
                      onClick={() => handleEmailActivation(selected)}
                      disabled={
                        emailSaving ||
                        selectedEmail.trim().toLowerCase() !==
                          selected.email.toLowerCase()
                      }
                    >
                      Email portal activation link
                    </button>
                  )}
                  {selected.email && selected.status === "active" && (
                    <button
                      type="button"
                      className={`${buttonSecondary} mt-2 w-full`}
                      onClick={() => handleCopyActivationLink(selected)}
                      disabled={
                        emailSaving ||
                        selectedEmail.trim().toLowerCase() !==
                          selected.email.toLowerCase()
                      }
                    >
                      Copy portal activation link
                    </button>
                  )}
                  {accessMessage && (
                    <p className="mt-2 text-xs text-muted">{accessMessage}</p>
                  )}
                </div>

                <div className="mt-6 flex flex-col gap-2">
                  <Link
                    href={`/dashboard/employees/${selected.id}`}
                    className={buttonPrimary}
                  >
                    Manage salary and pay items
                  </Link>
                  <LeavingControls
                    key={`${selected.id} ${selected.leavingDate}`}
                    employee={selected}
                    saving={statusSaving}
                    onSave={(change) => handleLeaving(selected, change)}
                  />
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">
                Select an employee to see their details.
              </p>
            )}
          </Card>
        </div>
      </div>
    </main>
  );
}