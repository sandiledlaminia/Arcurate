"use client";

import { useEffect, useState, type FormEvent } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_APPEARANCE, parseAppearance, type Appearance } from "@/lib/appearance";
import { Card, buttonPrimary } from "@/components/ui";
import AppearanceFields from "@/components/AppearanceFields";

export default function AppearanceSettings({ tenantId, uid }: { tenantId: string; uid: string }) {
  const [draft, setDraft] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "appearance"), (snapshot) => {
    try {
      setDraft(parseAppearance(snapshot.exists() ? snapshot.data() : null));
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not read company appearance.");
    }
    setLoaded(true);
  }, (err) => { setLoadError(err.message); setLoaded(true); }), [tenantId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await setDoc(doc(db, "tenants", tenantId, "settings", "appearance"), {
        ...draft, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      setMessage("Company appearance saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save company appearance.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">Company appearance</h2>
      <p className="mt-1 text-sm text-muted">Choose the colors and corners for everyone in the admin and employee web portals.</p>
      {!loaded ? <p className="mt-4 text-sm">Loading appearance...</p> : loadError ? (
        <p role="alert" className="mt-4 text-sm text-danger">{loadError}</p>
      ) : (
        <form onSubmit={save} className="mt-4 space-y-4">
          <AppearanceFields value={draft} onChange={(value) => { setDraft(value); setMessage(""); }} />
          {message && <p role="status" className="text-sm">{message}</p>}
          <button className={buttonPrimary} disabled={saving}>{saving ? "Saving..." : "Save appearance"}</button>
        </form>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
    </Card>
  );
}
