"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseLeaveNotifications } from "@/lib/notification-settings";
import { SettingsBlock, useSettingsSave } from "@/components/SettingsSave";

export default function NotificationSettings({ tenantId, uid, sub = false }: { tenantId: string; uid: string; sub?: boolean }) {
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "notifications"), (snapshot) => {
    try { setEnabled(parseLeaveNotifications(snapshot.exists() ? snapshot.data() : null)); setLoadError(""); }
    catch (err) { setLoadError(err instanceof Error ? err.message : "Could not read notification settings."); }
    setLoaded(true);
  }, (err) => { setLoadError(err.message); setLoaded(true); }), [tenantId]);

  async function save() {
    await setDoc(doc(db, "tenants", tenantId, "settings", "notifications"), {
      inAppLeaveRequests: enabled, updatedBy: uid, updatedAt: serverTimestamp(),
    });
    setDirty(false);
  }
  useSettingsSave("Leave notifications", loaded ? save : null, dirty);

  return <SettingsBlock sub={sub} title="Leave notifications" description="Show leave request notifications in the HR and owner dashboard. Email delivery is not available yet.">
    {loaded ? <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={(event) => { setEnabled(event.target.checked); setDirty(true); }} />In-app leave notifications</label>
      {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
    </div> : <p className="text-sm">Loading notifications…</p>}
  </SettingsBlock>;
}
