"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
} from "firebase/firestore";
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
  type StorageReference,
} from "firebase/storage";
import { Plus, Search } from "lucide-react";
import { auth, db, storage } from "@/lib/firebase";
import { Avatar, Badge, Card, Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

type Employee = {
  id: string;
  fullName: string;
  email?: string;
  idNumber: string;
  jobTitle: string;
  startDate: string;
  basicSalaryCents: number;
  status: string;
  photoUrl?: string;
  payItems?: unknown[];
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

function normalizeWorkEmail(value: string) {
  return value.trim().toLowerCase();
}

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
  const router = useRouter();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [salary, setSalary] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [emailDrafts, setEmailDrafts] = useState<Record<string, string>>({});
  const [emailSaving, setEmailSaving] = useState(false);
  const [activationPreparing, setActivationPreparing] = useState(false);
  const [accessMessage, setAccessMessage] = useState("");

  useEffect(() => {
    let unsubscribeList: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/login");
        return;
      }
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
          (snap) => {
            setEmployees(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<Employee, "id">),
              }))
            );
          },
          (err) => setError(err.message)
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not load employees."
        );
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeList) unsubscribeList();
    };
  }, [router]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    const supportedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (file && !supportedTypes.includes(file.type)) {
      setError("Choose a JPEG, PNG, GIF, or WebP image.");
      event.currentTarget.value = "";
      return;
    }
    if (file && file.size > 5 * 1024 * 1024) {
      setError("Profile photos must be 5 MB or smaller.");
      event.currentTarget.value = "";
      return;
    }

    setError("");
    setPhotoFile(file);
    setPhotoPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!tenantId) return;
    setError("");
    const normalizedEmail = normalizeWorkEmail(email);
    if (
      employees.some(
        (employee) => employee.email?.toLowerCase() === normalizedEmail
      )
    ) {
      setError("That work email is already assigned to an employee.");
      return;
    }

    const salaryNumber = parseFloat(salary);
    if (isNaN(salaryNumber) || salaryNumber < 0) {
      setError("Enter a valid salary.");
      return;
    }

    setSaving(true);
    let uploadedPhoto: StorageReference | null = null;
    let photoUploaded = false;
    try {
      const employeeRef = doc(collection(db, "tenants", tenantId, "employees"));
      let photoUrl: string | undefined;
      if (photoFile) {
        uploadedPhoto = ref(
          storage,
          `tenants/${tenantId}/employees/${employeeRef.id}/profile-photo`
        );
        await uploadBytes(uploadedPhoto, photoFile, {
          contentType: photoFile.type,
        });
        photoUploaded = true;
        photoUrl = await getDownloadURL(uploadedPhoto);
      }

      await setDoc(employeeRef, {
        fullName: fullName.trim(),
        email: normalizedEmail,
        idNumber: idNumber.trim(),
        jobTitle: jobTitle.trim(),
        startDate,
        basicSalaryCents: Math.round(salaryNumber * 100),
        status: "active",
        ...(photoUrl ? { photoUrl } : {}),
        createdAt: serverTimestamp(),
      });
      setFullName("");
      setEmail("");
      setIdNumber("");
      setJobTitle("");
      setStartDate("");
      setSalary("");
      setPhotoFile(null);
      setPhotoPreviewUrl(null);
      if (photoInputRef.current) photoInputRef.current.value = "";
      setShowForm(false);
      setSelectedId(employeeRef.id);
    } catch (err) {
      let cleanupMessage = "";
      if (photoUploaded && uploadedPhoto) {
        try {
          await deleteObject(uploadedPhoto);
        } catch (cleanupError) {
          cleanupMessage = ` The uploaded photo could not be removed: ${
            cleanupError instanceof Error
              ? cleanupError.message
              : "unknown cleanup error"
          }`;
        }
      }
      const reason = err instanceof Error ? err.message : "Could not add employee.";
      const photoFailed =
        photoFile !== null &&
        !photoUploaded &&
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        String((err as { code: unknown }).code).startsWith("storage/");
      setError(
        photoFailed
          ? `The profile photo could not be uploaded, so the employee was not saved. Remove the photo to save without it, or check that Firebase Storage is set up for this project. (${reason})${cleanupMessage}`
          : `${reason}${cleanupMessage}`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEmail(employee: Employee) {
    if (!tenantId) return;
    const normalizedEmail = normalizeWorkEmail(
      emailDrafts[employee.id] ?? employee.email ?? ""
    );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid work email.");
      return;
    }
    if (
      employees.some(
        (other) =>
          other.id !== employee.id &&
          other.email?.toLowerCase() === normalizedEmail
      )
    ) {
      setError("That work email is already assigned to another employee.");
      return;
    }

    setError("");
    setAccessMessage("");
    setEmailSaving(true);
    try {
      await updateDoc(doc(db, "tenants", tenantId, "employees", employee.id), {
        email: normalizedEmail,
      });
      setEmailDrafts((drafts) => ({ ...drafts, [employee.id]: normalizedEmail }));
      setAccessMessage("Work email saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the work email."
      );
    } finally {
      setEmailSaving(false);
    }
  }

  async function handleCopyActivationLink(employee: Employee) {
    if (!tenantId || !employee.email) return;
    const url = new URL("/activate", window.location.origin);
    url.searchParams.set("tenantId", tenantId);
    url.searchParams.set("employeeId", employee.id);
    try {
      await navigator.clipboard.writeText(url.toString());
      setError("");
    } catch (err) {
      setAccessMessage("");
      setError(
        err instanceof Error
          ? `Could not copy the activation link: ${err.message}`
          : "Could not copy the activation link."
      );
      return;
    }

    setActivationPreparing(true);
    let preparedCount = 0;
    let preparationNote = "";
    try {
      const runs = await getDocs(collection(db, "tenants", tenantId, "payRuns"));
      let batch = writeBatch(db);
      let batchCount = 0;

      for (const run of runs.docs) {
        if (run.data().status !== "finalized") continue;
        const payslipRef: DocumentReference = doc(
          db,
          "tenants",
          tenantId,
          "payRuns",
          run.id,
          "payslips",
          employee.id
        );
        const payslip: DocumentSnapshot = await getDoc(payslipRef);
        if (!payslip.exists()) continue;
        const data: DocumentData = payslip.data();
        if (data.tenantId === tenantId && data.period === run.id) continue;

        batch.update(payslipRef, { tenantId, period: run.id });
        batchCount += 1;
        if (batchCount === 450) {
          await batch.commit();
          preparedCount += batchCount;
          batch = writeBatch(db);
          batchCount = 0;
        }
      }

      if (batchCount > 0) {
        await batch.commit();
        preparedCount += batchCount;
      }
    } catch (err) {
      preparationNote = ` Older payslips could not all be prepared: ${
        err instanceof Error ? err.message : "unknown error"
      }`;
    } finally {
      setActivationPreparing(false);
    }

    const historyMessage =
      preparedCount === 1
        ? "1 older payslip was prepared."
        : `${preparedCount} older payslips were prepared.`;
    setAccessMessage(
      `Activation link copied for ${employee.email}. ${historyMessage}${preparationNote}`
    );
  }

  async function handleToggleStatus(emp: Employee) {
    if (!tenantId) return;
    setError("");
    setStatusSaving(true);
    try {
      await updateDoc(doc(db, "tenants", tenantId, "employees", emp.id), {
        status: emp.status === "active" ? "inactive" : "active",
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not update employee status."
      );
    } finally {
      setStatusSaving(false);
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
          onClick={() => setShowForm((open) => !open)}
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
                required
              />
            </Field>
            <Field label="ID number">
              <input
                className="field"
                placeholder="National ID number"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value)}
                required
              />
            </Field>
            <Field label="Job title">
              <input
                className="field"
                placeholder="e.g. Accountant"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                required
              />
            </Field>
            <Field label="Start date">
              <input
                className="field"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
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
            <Field label="Monthly basic salary (E)" hint="Before tax and deductions">
              <input
                className="field"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                required
              />
            </Field>
            <div className="flex items-end">
              <button
                className={`${buttonPrimary} w-full`}
                disabled={saving || !tenantId}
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
                        <Avatar name={emp.fullName} photoUrl={emp.photoUrl} />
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
                    photoUrl={selected.photoUrl}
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
                    value={formatMoney(selected.basicSalaryCents)}
                  />
                  <DetailRow
                    label="Pay items"
                    value={(selected.payItems ?? []).length}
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
                      onClick={() => handleCopyActivationLink(selected)}
                      disabled={
                        emailSaving ||
                        activationPreparing ||
                        selectedEmail.trim().toLowerCase() !==
                          selected.email.toLowerCase()
                      }
                    >
                      {activationPreparing
                        ? "Preparing link..."
                        : "Copy portal activation link"}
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
                    Manage pay items
                  </Link>
                  <button
                    onClick={() => handleToggleStatus(selected)}
                    disabled={statusSaving}
                    className={buttonSecondary}
                  >
                    {selected.status === "active" ? "Deactivate" : "Activate"}
                  </button>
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