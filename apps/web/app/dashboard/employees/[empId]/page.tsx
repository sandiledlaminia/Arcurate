"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import {
  arrayRemove,
  arrayUnion,
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
} from "firebase/firestore";
import { Avatar, buttonBack } from "@/components/ui";
import { auth, db } from "@/lib/firebase";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import ScreenLoading from "@/components/ScreenLoading";

type PayItem = {
  name: string;
  kind: "earning" | "deduction";
  taxable: boolean;
  reducesTaxable?: boolean;
  amountCents: number;
};

type Employee = {
  fullName: string;
  jobTitle: string;
  basicSalaryCents: number;
  photoUrl?: string;
  payItems?: PayItem[];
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

function describeKind(item: PayItem) {
  if (item.kind === "deduction") {
    return item.reducesTaxable ? "Deduction (reduces taxable pay)" : "Deduction (after tax)";
  }
  return item.taxable ? "Earning (taxable)" : "Earning (not taxable)";
}

// The real page content. It reads the address with useParams(),
// so it must live inside <Suspense> (see the wrapper at the bottom).
function EmployeeDetail() {
  const router = useRouter();
  const { empId } = useParams<{ empId: string }>();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [type, setType] = useState("earning-taxable");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let unsubscribeDoc: (() => void) | null = null;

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

        unsubscribeDoc = onSnapshot(
          doc(db, "tenants", tid, "employees", empId),
          (snap) => {
            if (!snap.exists()) {
              setError("Employee not found.");
              return;
            }
            setEmployee(snap.data() as Employee);
          },
          (err) => setError(err.message)
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Could not load employee details."
        );
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeDoc) unsubscribeDoc();
    };
  }, [router, empId]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!tenantId) return;
    setError("");

    const amountNumber = parseFloat(amount);
    if (isNaN(amountNumber) || amountNumber <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }

    const item: PayItem = {
      name: name.trim(),
      kind: type.startsWith("deduction") ? "deduction" : "earning",
      taxable: type === "earning-taxable",
      ...(type === "deduction-allowable" ? { reducesTaxable: true } : {}),
      amountCents: Math.round(amountNumber * 100),
    };

    setSaving(true);
    try {
      await updateDoc(doc(db, "tenants", tenantId, "employees", empId), {
        payItems: arrayUnion(item),
      });
      setName("");
      setAmount("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not add the pay item.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(item: PayItem) {
    if (!tenantId) return;
    setError("");
    try {
      await updateDoc(doc(db, "tenants", tenantId, "employees", empId), {
        payItems: arrayRemove(item),
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not remove the pay item."
      );
    }
  }

  if (!employee) {
    if (!error) return <ScreenLoading pane label="Loading employee details" />;
    return (
      <main className="flex items-center gap-3 text-sm text-muted">
        <span className="text-red-600">{error}</span>
      </main>
    );
  }

  const items = employee.payItems ?? [];

  return (
    <main>
      <Link href="/dashboard/employees" className={buttonBack}>
        ← Back to employees
      </Link>
      <div className="mb-6 mt-4 flex items-center gap-4">
        <Avatar
          name={employee.fullName}
          photoUrl={employee.photoUrl}
          size="lg"
        />
        <div>
          <h2 className="text-2xl font-bold">{employee.fullName}</h2>
          <p className="text-sm text-gray-600">
            {employee.jobTitle} · Basic salary {formatMoney(employee.basicSalaryCents)}
          </p>
        </div>
      </div>

      <h2 className="mb-3 text-lg font-semibold">Allowances and deductions</h2>
      <p className="mb-4 text-sm text-gray-600">
        These apply every month. Mark a deduction as reducing taxable pay only
        when it is allowable under ERS rules. All deductions reduce net pay.
        Non-cash benefits are not supported: earnings entered here increase
        cash pay.
      </p>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <form onSubmit={handleAdd} className="grid gap-3">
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
          step="0.01"
          min="0.01"
          placeholder="Monthly amount (E)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        <button
          className="rounded bg-black p-2 text-white disabled:opacity-50"
          disabled={saving || !tenantId}
        >
          {saving ? (
            <SegmentedLoadingIndicator label="Saving employee pay item" segmentSize={3} />
          ) : (
            "Add item"
          )}
        </button>
      </form>

      <div>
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
          {items.map((item, index) => (
            <tr key={index} className="border-b">
              <td className="py-2">{item.name}</td>
              <td>{describeKind(item)}</td>
              <td className="text-right">{formatMoney(item.amountCents)}</td>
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
      </div>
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
        <ScreenLoading pane label="Loading employee details" />
      }
    >
      <EmployeeDetail />
    </Suspense>
  );
}