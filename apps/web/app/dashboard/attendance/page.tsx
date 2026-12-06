"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { buttonPrimary, buttonSecondary, Card } from "@/components/ui";
import AttendanceSummary from "@/components/AttendanceSummary";

type Tag = { id: string; name: string; active: boolean };

export default function AttendanceAdminPage() {
  const [tenantId, setTenantId] = useState("");
  const [tags, setTags] = useState<Tag[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let stopTags: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, async (user) => {
      stopTags?.();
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
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load attendance.");
      }
    });
    return () => { active = false; stopAuth(); stopTags?.(); };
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
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {tenantId && <AttendanceSummary tenantId={tenantId} />}
      <Card>
        <h2 className="text-lg font-semibold">Door tags</h2>
        <p className="mt-1 text-sm text-muted">Static NFC links do not prove presence; all clock-ins require review.</p>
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
    </div>
  );
}
