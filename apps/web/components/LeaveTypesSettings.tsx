"use client";

import { useEffect, useState, type FormEvent } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { Card, buttonPrimary } from "@/components/ui";
import { db } from "@/lib/firebase";
import { DEFAULT_LEAVE_TYPES, parseLeaveTypesSettings } from "@/lib/leave-types";

export default function LeaveTypesSettings({ tenantId, uid }: { tenantId: string; uid: string }) {
  const [draft, setDraft] = useState(DEFAULT_LEAVE_TYPES);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "leaveTypes"), (snapshot) => {
    try { setDraft(parseLeaveTypesSettings(snapshot.exists() ? snapshot.data() : null)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not read leave settings."); }
    setLoaded(true);
  }, (err) => { setError(err.message); setLoaded(true); }), [tenantId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      await setDoc(doc(db, "tenants", tenantId, "settings", "leaveTypes"), {
        ...draft, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setMessage("Leave types saved. Existing requests are unchanged.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save leave types."); }
    finally { setSaving(false); }
  }
  return <Card>
    <h2 className="text-lg font-semibold">Leave types</h2>
    <p className="mt-1 text-sm text-muted">Choose which types employees may request. Annual leave remains enabled.</p>
    {loaded ? <form onSubmit={save} className="mt-4 space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.sickEnabled} onChange={(event) => setDraft({ ...draft, sickEnabled: event.target.checked })} />Sick leave</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.otherEnabled} onChange={(event) => setDraft({ ...draft, otherEnabled: event.target.checked })} />Other leave</label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
      <button className={buttonPrimary} disabled={saving}>{saving ? "Saving…" : "Save leave types"}</button>
    </form> : <p className="mt-4 text-sm">Loading leave types…</p>}
  </Card>;
}
