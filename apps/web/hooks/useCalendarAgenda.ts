"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  DEFAULT_CALENDAR_PREFERENCES,
  parseCalendarPreferences,
  type CalendarEvent,
  type CalendarLeaveRequest,
  type CalendarPreferences,
} from "@/lib/calendar";

type EventSnapshot = {
  tenantId: string;
  events: CalendarEvent[];
  error: string;
};

type LeaveSnapshot = {
  scopeKey: string;
  requests: CalendarLeaveRequest[];
  error: string;
};

type PreferencesSnapshot = {
  tenantId: string;
  preferences: CalendarPreferences;
  error: string;
};

function subscribeToDateChange(onStoreChange: () => void) {
  const interval = window.setInterval(onStoreChange, 60_000);
  return () => window.clearInterval(interval);
}

function getCurrentDateKey() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getServerDateKey() {
  return "";
}

export function useTodayDateKey() {
  return useSyncExternalStore(
    subscribeToDateChange,
    getCurrentDateKey,
    getServerDateKey
  );
}

export function useCalendarAgenda(tenantId: string | null, employeeId?: string) {
  const [eventSnapshot, setEventSnapshot] = useState<EventSnapshot | null>(null);
  const [leaveSnapshot, setLeaveSnapshot] = useState<LeaveSnapshot | null>(null);
  const [preferencesSnapshot, setPreferencesSnapshot] =
    useState<PreferencesSnapshot | null>(null);
  const leaveScopeKey = `${tenantId ?? ""}:${employeeId ?? "all"}`;

  useEffect(() => {
    if (!tenantId) return;

    const unsubscribeEvents = onSnapshot(
      collection(db, "tenants", tenantId, "calendarEvents"),
      (snapshot) => {
        setEventSnapshot({
          tenantId,
          events: snapshot.docs.map((item) => ({
            id: item.id,
            ...(item.data() as Omit<CalendarEvent, "id">),
          })),
          error: "",
        });
      },
      (error) => {
        setEventSnapshot({ tenantId, events: [], error: error.message });
      }
    );

    const leaveCollection = collection(db, "tenants", tenantId, "leaveRequests");
    const leaveQuery = employeeId
      ? query(leaveCollection, where("employeeId", "==", employeeId))
      : leaveCollection;
    const unsubscribeLeave = onSnapshot(
      leaveQuery,
      (snapshot) => {
        setLeaveSnapshot({
          scopeKey: leaveScopeKey,
          requests: snapshot.docs.map((item) => ({
            id: item.id,
            ...(item.data() as Omit<CalendarLeaveRequest, "id">),
          })),
          error: "",
        });
      },
      (error) => {
        setLeaveSnapshot({
          scopeKey: leaveScopeKey,
          requests: [],
          error: error.message,
        });
      }
    );

    const unsubscribePreferences = onSnapshot(
      doc(db, "tenants", tenantId, "settings", "calendar"),
      (snapshot) => {
        try {
          setPreferencesSnapshot({
            tenantId,
            preferences: parseCalendarPreferences(
              snapshot.exists() ? snapshot.data() : null
            ),
            error: "",
          });
        } catch (error) {
          setPreferencesSnapshot({
            tenantId,
            preferences: { ...DEFAULT_CALENDAR_PREFERENCES },
            error:
              error instanceof Error
                ? error.message
                : "Could not read the calendar settings.",
          });
        }
      },
      (error) => {
        setPreferencesSnapshot({
          tenantId,
          preferences: { ...DEFAULT_CALENDAR_PREFERENCES },
          error: error.message,
        });
      }
    );

    return () => {
      unsubscribeEvents();
      unsubscribeLeave();
      unsubscribePreferences();
    };
  }, [tenantId, employeeId, leaveScopeKey]);

  const currentEvents =
    eventSnapshot?.tenantId === tenantId ? eventSnapshot : null;
  const currentLeave =
    leaveSnapshot?.scopeKey === leaveScopeKey ? leaveSnapshot : null;
  const currentPreferences =
    preferencesSnapshot?.tenantId === tenantId ? preferencesSnapshot : null;

  return {
    events: currentEvents?.events ?? [],
    leaveRequests: currentLeave?.requests ?? [],
    calendarPreferences:
      currentPreferences?.preferences ?? DEFAULT_CALENDAR_PREFERENCES,
    eventsError: currentEvents?.error ?? "",
    leaveError: currentLeave?.error ?? "",
    preferencesError: currentPreferences?.error ?? "",
    preferencesLoading: !currentPreferences,
    loading: !currentEvents || !currentLeave,
  };
}
