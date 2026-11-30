"use client";

import { useEffect, useState, type FormEvent } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseLeaveNotifications } from "@/lib/notification-settings";
import { buttonPrimary, Card } from "@/components/ui";

export default function NotificationSettings({ tenantId, uid }: { tenantId: string; uid: string }) {
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "notifications"), (snapshot) => {
    try { setEnabled(parseLeaveNotifications(snapshot.exists() ? snapshot.data() : null)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not read notification settings."); }
    setLoaded(true);
  }, (err) => { setError(err.message); setLoaded(true); }), [tenantId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      await setDoc(doc(db, "tenants", tenantId, "settings", "notifications"), {
        inAppLeaveRequests: enabled, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setMessage("Notification settings saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save notification settings."); }
    finally { setSaving(false); }
  }

  return <Card>
    <h2 className="text-lg font-semibold">Leave notifications</h2>
    <p className="mt-1 text-sm text-muted">Show leave request notifications in the HR and owner dashboard. Email delivery is not available yet.</p>
    {loaded ? <form onSubmit={save} className="mt-4 space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />In-app leave notifications</label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
      <button className={buttonPrimary} disabled={saving}>{saving ? "Saving…" : "Save notifications"}</button>
    </form> : <p className="mt-4 text-sm">Loading notifications…</p>}
  </Card>;
}
