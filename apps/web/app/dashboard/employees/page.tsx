"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { Plus, Search, X } from "lucide-react";
import BusyLabel from "@/components/BusyLabel";
import { Avatar, Badge, Card, Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import LeavingControls from "@/components/LeavingControls";

import type { Employee } from "@/domain/employees/employee";
import { currencyStep, currencySymbol, formatMoney, parseMoney } from "@/domain/money/money";
import { useApiQuery, useMe, useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import { formatCalendarDate } from "@/lib/calendar";
import { findProblem, uploadFile } from "@/lib/upload";

const NO_EMPLOYEES: Employee[] = [];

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
  const { data, error: loadError, isPending } = useApiQuery<{ employees: Employee[] }>("/employees");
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
  // Until someone is chosen, show the first person, so the panel is never empty.
  const selected = useMemo(
    () => employees.find((emp) => emp.id === selectedId) ?? visible[0] ?? null,
    [employees, selectedId, visible]
  );
  const panelRef = useRef<HTMLDivElement>(null);

  function select(id: string) {
    setSelectedId(id);
    setAccessMessage("");
    // On a small screen the details are below the list, out of sight.
    if (window.matchMedia("(max-width: 1023px)").matches) panelRef.current?.scrollIntoView({ behavior: "smooth" });
  }
  const selectedEmail = selected
    ? emailDrafts[selected.id] ?? selected.email ?? ""
    : "";
  const emailChanged = selected !== null && selectedEmail.trim().toLowerCase() !== (selected.email ?? "").toLowerCase();

  return (
    <main className="page">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {showForm && (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">New employee</h2>
          <form onSubmit={handleAdd} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
            <div>
              {/* Takes the height of a label, so the button lines up with the fields beside it. */}
              <span aria-hidden="true" className="field-label invisible max-sm:hidden">&nbsp;</span>
              <button
                data-tip="employee-save"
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

      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Card flush>
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
            <div className="relative min-w-52 flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                <Search size={16} />
              </span>
              <input
                className="field field-with-icon"
                aria-label="Search employees"
                placeholder={`Search ${employees.length} ${employees.length === 1 ? "employee" : "employees"} by name or job title`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              type="button"
              data-tip={showForm ? undefined : "employee-add"}
              disabled={saving}
              onClick={() => {
                // The employee is already saved, so closing means "no photo".
                if (showForm && savedEmployee) {
                  clearForm();
                  setError("");
                }
                setShowForm(!showForm);
              }}
              className={showForm ? buttonSecondary : buttonPrimary}
            >
              {showForm ? <X size={18} /> : <Plus size={18} />}
              {showForm ? "Close form" : "Add employee"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Employee</th><th>Position</th><th>Joined</th><th>Status</th></tr></thead>
              <tbody>
                {visible.map((emp) => (
                  <tr
                    key={emp.id}
                    onClick={() => select(emp.id)}
                    className={`cursor-pointer hover-tint ${emp.id === selected?.id ? "bg-tint" : ""}`}
                  >
                    <td>
                      {/* A button, so the list also works with a keyboard. */}
                      <button type="button" aria-pressed={emp.id === selected?.id} className="flex items-center gap-3 text-left font-medium">
                        <Avatar name={emp.fullName} photoUrl={emp.photoUrl ?? undefined} />
                        {emp.fullName}
                      </button>
                    </td>
                    <td>{emp.jobTitle}</td>
                    <td className="whitespace-nowrap">{formatCalendarDate(emp.startDate)}</td>
                    <td>
                      <Badge tone={emp.status === "active" ? "green" : "gray"}>
                        {emp.status === "active" ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-muted">
                      {isPending ? "Loading…" : employees.length === 0
                        ? "No employees yet. Use Add employee to create the first one."
                        : "No employees match your search."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <div ref={panelRef} className="scroll-mt-4">
          <Card className="h-full">
            {selected ? (
              <>
                <div className="mb-4 flex items-center gap-4 border-b border-line pb-4">
                  <Avatar name={selected.fullName} photoUrl={selected.photoUrl ?? undefined} size="lg" />
                  <div className="min-w-0">
                    <h2 className="break-words text-lg font-semibold">{selected.fullName}</h2>
                    <p className="text-sm text-muted">{selected.jobTitle}</p>
                  </div>
                </div>

                <div className="space-y-2 text-sm">
                  <DetailRow label="ID number" value={selected.idNumber} />
                  <DetailRow label="Joined" value={formatCalendarDate(selected.startDate)} />
                  <DetailRow
                    label="Basic salary"
                    value={formatMoney(selected.basicSalaryMinor, selected.currency)}
                  />
                  <DetailRow
                    label="Allowances and deductions"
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

                <div className="mt-4 border-t border-line pt-4">
                  <Field
                    label="Work email"
                    hint="They use this address to open their employee portal."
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
                  {emailChanged ? (
                    <button
                      type="button"
                      className={`${buttonPrimary} mt-3 w-full`}
                      onClick={() => handleSaveEmail(selected)}
                      disabled={emailSaving || !selectedEmail.trim()}
                    >
                      <BusyLabel busy={emailSaving} label="Saving">Save work email</BusyLabel>
                    </button>
                  ) : selected.email && selected.status === "active" && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" data-tip="employee-invite" className={`${buttonSecondary} !px-2`} onClick={() => handleEmailActivation(selected)} disabled={emailSaving}>
                        Email portal link
                      </button>
                      <button type="button" className={`${buttonSecondary} !px-2`} onClick={() => handleCopyActivationLink(selected)} disabled={emailSaving}>
                        Copy portal link
                      </button>
                    </div>
                  )}
                  {accessMessage && (
                    <p role="status" className="mt-2 text-xs text-muted">{accessMessage}</p>
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                  <Link
                    href={`/dashboard/employees/${selected.id}`}
                    data-tip="employee-pay"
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