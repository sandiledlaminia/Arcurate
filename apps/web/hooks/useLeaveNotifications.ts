"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  parseLeaveNotification, parseLeaveNotifications, unreadNotificationCount,
  type LeaveNotification,
} from "@/lib/notification-settings";

export function useLeaveNotifications(tenantId: string | null) {
  const [uid, setUid] = useState("");
  const [visible, setVisible] = useState(false);
  const [requests, setRequests] = useState<LeaveNotification[] | null>(null);
  const [readIds, setReadIds] = useState<Set<string> | null>(null);
  const [permissionError, setPermissionError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [readError, setReadError] = useState("");

  useEffect(() => {
    let stopMember: (() => void) | undefined;
    let stopSettings: (() => void) | undefined;
    let stopRequests: (() => void) | undefined;
    let stopReads: (() => void) | undefined;

    function stopData() {
      stopRequests?.();
      stopReads?.();
      stopRequests = undefined;
      stopReads = undefined;
      setRequests(null);
      setReadIds(null);
      setRequestError("");
      setReadError("");
    }

    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopMember?.();
      stopSettings?.();
      stopData();
      setVisible(false);
      setUid("");
      setPermissionError("");
      if (!user || !tenantId) return;
      setUid(user.uid);
      stopMember = onSnapshot(doc(db, "tenants", tenantId, "members", user.uid), (member) => {
        stopSettings?.();
        stopData();
        const canReview = member.exists() && ["owner", "hr"].includes(member.data().role);
        setVisible(canReview);
        setPermissionError("");
        if (!canReview) return;
        stopSettings = onSnapshot(doc(db, "tenants", tenantId, "settings", "notifications"), (settings) => {
          stopData();
          try {
            const enabled = parseLeaveNotifications(settings.exists() ? settings.data() : null);
            setVisible(enabled);
            setPermissionError("");
            if (!enabled) return;
            stopRequests = onSnapshot(
              query(collection(db, "tenants", tenantId, "leaveRequests"), orderBy("createdAt", "desc")),
              (snapshot) => {
                try {
                  setRequests(snapshot.docs.map((item) => parseLeaveNotification(item.id, item.data())));
                  setRequestError("");
                } catch (error) {
                  setRequests(null);
                  setRequestError(error instanceof Error ? error.message : "Could not read leave notifications.");
                }
              },
              (error) => { setRequests(null); setRequestError(`Could not load leave notifications: ${error.message}`); }
            );
            stopReads = onSnapshot(
              collection(db, "tenants", tenantId, "members", user.uid, "leaveNotificationReads"),
              (snapshot) => { setReadIds(new Set(snapshot.docs.map((item) => item.id))); setReadError(""); },
              (error) => { setReadIds(null); setReadError(`Could not load notification read status: ${error.message}`); }
            );
          } catch (error) {
            setVisible(true);
            setPermissionError(error instanceof Error ? error.message : "Could not read notification settings.");
          }
        }, (error) => {
          stopData();
          setVisible(true);
          setPermissionError(`Could not load notification settings: ${error.message}`);
        });
      }, (error) => {
        stopSettings?.();
        stopData();
        setVisible(true);
        setPermissionError(`Could not load notification permissions: ${error.message}`);
      });
    });

    return () => {
      stopAuth();
      stopMember?.();
      stopSettings?.();
      stopRequests?.();
      stopReads?.();
    };
  }, [tenantId]);

  const unreadCount = useMemo(
    () => requests && readIds ? unreadNotificationCount(requests, readIds) : null,
    [requests, readIds]
  );

  const markRead = useCallback(async (id: string) => {
    if (!tenantId || !uid || !readIds) throw new Error("Notification read status is not available.");
    if (readIds.has(id)) return;
    await setDoc(doc(db, "tenants", tenantId, "members", uid, "leaveNotificationReads", id), {
      readAt: serverTimestamp(),
    });
  }, [tenantId, uid, readIds]);

  return {
    visible, requests, readIds, unreadCount, markRead,
    error: permissionError || requestError || readError,
  };
}
