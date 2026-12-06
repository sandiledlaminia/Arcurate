"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_LEAVE_TYPES, parseLeaveTypesSettings } from "@/lib/leave-types";
import { SettingsBlock, useSettingsSave } from "@/components/SettingsSave";

export default function LeaveTypesSettings({ tenantId, uid, sub = false }: { tenantId: string; uid: string; sub?: boolean }) {
  const [draft, setDraft] = useState(DEFAULT_LEAVE_TYPES);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => onSnapshot(doc(db, "tenants", tenantId, "settings", "leaveTypes"), (snapshot) => {
    try { setDraft(parseLeaveTypesSettings(snapshot.exists() ? snapshot.data() : null)); setLoadError(""); }
    catch (err) { setLoadError(err instanceof Error ? err.message : "Could not read leave settings."); }
    setLoaded(true);
  }, (err) => { setLoadError(err.message); setLoaded(true); }), [tenantId]);

  async function save() {
    await setDoc(doc(db, "tenants", tenantId, "settings", "leaveTypes"), {
      ...draft, updatedBy: uid, updatedAt: serverTimestamp(),
    });
    setDirty(false);
  }
  useSettingsSave("Leave types", loaded ? save : null, dirty);
  const edit = (next: typeof draft) => { setDraft(next); setDirty(true); };

  return <SettingsBlock sub={sub} title="Leave types" description="Choose which types employees may request. Annual leave remains enabled. Existing requests are unchanged.">
    {loaded ? <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.sickEnabled} onChange={(event) => edit({ ...draft, sickEnabled: event.target.checked })} />Sick leave</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.otherEnabled} onChange={(event) => edit({ ...draft, otherEnabled: event.target.checked })} />Other leave</label>
      {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
    </div> : <p className="text-sm">Loading leave types…</p>}
  </SettingsBlock>;
}
