"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, type Timestamp } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { buttonPrimary, buttonSecondary, Card } from "@/components/ui";
import AttendanceSummary from "@/components/AttendanceSummary";

type Tag = { id: string; name: string; active: boolean };
type Attendance = { id: string; employeeName: string; day: string; checkInAt: Timestamp; checkOutAt?: Timestamp; reviewStatus: string };

export default function AttendanceAdminPage() {
  const [tenantId, setTenantId] = useState("");
  const [tags, setTags] = useState<Tag[]>([]);
  const [records, setRecords] = useState<Attendance[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let stopTags: (() => void) | undefined;
    let stopRecords: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, async (user) => {
      stopTags?.();
      stopRecords?.();
      setTenantId("");
      if (!user) return;
      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        const id = profile.data()?.tenantId;
        if (typeof id !== "string") throw new Error("No company found for this account.");
        if (!active) return;
        setTenantId(id);
        const tenant = doc(db, "tenants", id);
        stopTags = onSnapshot(collection(tenant, "attendanceTags"), (snapshot) => {
          setTags(snapshot.docs.map((item) => ({ id: item.id, name: item.data().name, active: item.data().active })));
        }, (err) => setError(err.message));
        stopRecords = onSnapshot(query(collection(tenant, "attendance"), orderBy("day", "desc"), limit(100)), (snapshot) => {
          setRecords(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Attendance)));
        }, (err) => setError(err.message));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load attendance.");
      }
    });
    return () => { active = false; stopAuth(); stopTags?.(); stopRecords?.(); };
  }, []);

  async function createTag(event: React.FormEvent) {
    event.preventDefault();
    if (!tenantId || !auth.currentUser) return;
    setBusy(true);
    setError("");
    try {
      await addDoc(collection(db, "tenants", tenantId, "attendanceTags"), {
        name: name.trim(), active: true, createdBy: auth.currentUser.uid, createdAt: serverTimestamp(),
      });
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create tag.");
    } finally {
      setBusy(false);
    }
  }

  async function update(path: string, values: Record<string, unknown>) {
    setError("");
    try {
      await updateDoc(doc(db, "tenants", tenantId, path), values);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update attendance.");
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Static NFC links do not prove presence. All attendance requires review. Days use Africa/Johannesburg time.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {tenantId && <AttendanceSummary tenantId={tenantId} />}
      <Card>
        <h2 className="text-lg font-semibold">Door tags</h2>
        <form onSubmit={createTag} className="mt-4 flex flex-wrap gap-2">
          <input aria-label="Door name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required placeholder="Door name" className="border border-line bg-surface p-2" />
          <button className={buttonPrimary} disabled={busy || !name.trim()}>Create tag</button>
        </form>
        <ul className="mt-4 space-y-4">
          {tags.map((tag) => (
            <li key={tag.id} className="border-t border-line pt-3">
              <p>{tag.name} — {tag.active ? "Active" : "Revoked"}</p>
              <p className="break-all text-sm text-muted">{typeof window !== "undefined" ? `${window.location.origin}/attend?tenant=${encodeURIComponent(tenantId)}&tag=${encodeURIComponent(tag.id)}` : ""}</p>
              {tag.active && <button className={`${buttonSecondary} mt-2`} onClick={() => void update(`attendanceTags/${tag.id}`, { active: false })}>Revoke</button>}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Latest attendance (up to 100)</h2>
        <ul className="mt-4 space-y-4">
          {records.map((record) => (
            <li key={record.id} className="border-t border-line pt-3">
              <p className="font-medium">{record.employeeName} — {record.day}</p>
              <p className="text-sm text-muted">
                In: {record.checkInAt?.toDate().toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })}
                {" · "}Out: {record.checkOutAt?.toDate().toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" }) ?? "Not recorded"}
                {" · "}Unverified · {record.reviewStatus}
              </p>
              {record.reviewStatus === "pending" && <div className="mt-2 flex gap-2">
                {(["approved", "rejected"] as const).map((status) => (
                  <button key={status} className={buttonSecondary} onClick={() => void update(`attendance/${record.id}`, {
                    reviewStatus: status, reviewedBy: auth.currentUser?.uid, reviewedAt: serverTimestamp(),
                  })}>{status === "approved" ? "Approve" : "Reject"}</button>
                ))}
              </div>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
