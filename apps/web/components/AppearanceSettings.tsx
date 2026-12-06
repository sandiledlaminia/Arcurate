"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_APPEARANCE, parseAppearance, type Appearance } from "@/lib/appearance";
import AppearanceFields from "@/components/AppearanceFields";
import { SettingsBlock, useSettingsSave } from "@/components/SettingsSave";

export default function AppearanceSettings({ tenantId, uid, sub = false }: { tenantId: string; uid: string; sub?: boolean }) {
  const [draft, setDraft] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "appearance"), (snapshot) => {
    try {
      setDraft(parseAppearance(snapshot.exists() ? snapshot.data() : null));
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not read company appearance.");
    }
    setLoaded(true);
  }, (err) => { setLoadError(err.message); setLoaded(true); }), [tenantId]);

  async function save() {
    await setDoc(doc(db, "tenants", tenantId, "settings", "appearance"), {
      ...draft, updatedBy: uid, updatedAt: serverTimestamp(),
    });
    setDirty(false);
  }
  useSettingsSave("Company appearance", loaded && !loadError ? save : null, dirty);

  return (
    <SettingsBlock sub={sub} title="Company appearance" description="Choose the colors and corners for everyone in the admin and employee web portals.">
      {!loaded ? <p className="text-sm">Loading appearance...</p> : loadError ? (
        <p role="alert" className="text-sm text-danger">{loadError}</p>
      ) : (
        <AppearanceFields value={draft} onChange={(value) => { setDraft(value); setDirty(true); }} />
      )}
    </SettingsBlock>
  );
}
