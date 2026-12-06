"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { parseLeaveNotifications } from "@/lib/notification-settings";
import {
  parseTimesheetNotification, unreadTimesheetCount, type TimesheetNotification,
} from "@/lib/timesheet-notifications";

// Owners and HR see a notification whenever an employee submits or edits a timesheet.
export function useTimesheetNotifications(tenantId: string | null) {
  const [uid, setUid] = useState("");
  const [visible, setVisible] = useState(false);
  const [items, setItems] = useState<TimesheetNotification[] | null>(null);
  const [reads, setReads] = useState<Map<string, number> | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    let stops: Array<() => void> = [];
    function stopAll() {
      stops.forEach((stop) => stop());
      stops = [];
      setItems(null);
      setReads(null);
      setNames({});
    }
    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopAll();
      setVisible(false);
      setUid("");
      setError("");
      if (!user || !tenantId) return;
      setUid(user.uid);
      const base = ["tenants", tenantId] as const;
      let stopSettings: (() => void) | undefined;
      const stopMember = onSnapshot(doc(db, ...base, "members", user.uid), (member) => {
        stopSettings?.();
        stopAll();
        const canReview = member.exists() && ["owner", "hr"].includes(member.data().role);
        if (!canReview) { setVisible(false); return; }
        stopSettings = onSnapshot(doc(db, ...base, "settings", "notifications"), (settings) => {
          stopAll();
          try {
            const enabled = parseLeaveNotifications(settings.exists() ? settings.data() : null);
            setVisible(enabled);
            if (!enabled) return;
          } catch (err) {
            setVisible(true);
            setError(err instanceof Error ? err.message : "Could not read notification settings.");
            return;
          }
          setError("");
          const fail = (what: string) => (err: Error) => { setError(`Could not load ${what}: ${err.message}`); };
          stops.push(onSnapshot(
            query(collection(db, ...base, "timesheets"), orderBy("updatedAt", "desc"), limit(50)),
            (snapshot) => {
              try { setItems(snapshot.docs.map((item) => parseTimesheetNotification(item.id, item.data()))); setError(""); }
              catch (err) { setItems(null); setError(err instanceof Error ? err.message : "Could not read timesheet notifications."); }
            },
            fail("timesheet notifications")
          ));
          stops.push(onSnapshot(
            collection(db, ...base, "members", user.uid, "timesheetNotificationReads"),
            (snapshot) => setReads(new Map(snapshot.docs.map((item) => [item.id, item.data().readAt?.toMillis?.() ?? 0]))),
            fail("timesheet read status")
          ));
          stops.push(onSnapshot(
            collection(db, ...base, "employees"),
            (snapshot) => setNames(Object.fromEntries(snapshot.docs.map((item) => [item.id, String(item.data().fullName ?? "")]))),
            () => setNames({})
          ));
        }, (err) => { stopAll(); setVisible(true); setError(`Could not load notification settings: ${err.message}`); });
      }, (err) => { stopSettings?.(); stopAll(); setVisible(true); setError(`Could not load notification permissions: ${err.message}`); });
      stops.push(() => { stopMember(); stopSettings?.(); });
    });
    return () => { stopAuth(); stopAll(); };
  }, [tenantId]);

  const unreadCount = useMemo(() => items && reads ? unreadTimesheetCount(items, reads) : null, [items, reads]);

  const markRead = useCallback(async (id: string) => {
    if (!tenantId || !uid) throw new Error("Notification read status is not available.");
    await setDoc(doc(db, "tenants", tenantId, "members", uid, "timesheetNotificationReads", id), { readAt: serverTimestamp() });
  }, [tenantId, uid]);

  return { visible, items, reads, names, unreadCount, markRead, error };
}
