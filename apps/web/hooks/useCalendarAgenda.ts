"use client";

import { useSyncExternalStore } from "react";
import { localDay } from "@/domain/attendance/clock";
import type { CalendarEvent } from "@/domain/calendar/events";
import { DEFAULT_CALENDAR_SETTINGS, type CalendarSettings } from "@/domain/companies/settings";
import type { LeaveRequest } from "@/domain/leave/leave";
import { can } from "@/domain/permissions/permissions";
import { useApiQuery, useMe } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";

const NO_EVENTS: CalendarEvent[] = [];
const NO_LEAVE: LeaveRequest[] = [];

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

// Today, as YYYY-MM-DD: in the browser's time zone, or in the one given.
export function useTodayDateKey(timeZone?: string) {
  return useSyncExternalStore(
    subscribeToDateChange,
    timeZone ? () => localDay(new Date(), timeZone) : getCurrentDateKey,
    getServerDateKey
  );
}

// "company" shows everyone's leave. "own" shows only the signed-in employee's.
export function useCalendarAgenda(scope: "company" | "own") {
  const events = useApiQuery<{ events: CalendarEvent[] }>("/calendar-events");
  const role = useMe().data?.role;
  // Payroll users may not see leave, so do not ask for it.
  const showLeave = scope === "own" || (role !== undefined && can(role, "leave.read"));
  const leavePath = scope === "own" ? "/me/leave-requests" : "/leave-requests";
  const leave = useApiQuery<{ leaveRequests: LeaveRequest[] }>(showLeave ? leavePath : null);
  const preferences = useApiQuery<CalendarSettings>("/settings/calendar");
  const message = (error: unknown) => (error ? errorMessage(error, "Could not load the calendar.") : "");

  return {
    showLeave,
    events: events.data?.events ?? NO_EVENTS,
    leaveRequests: leave.data?.leaveRequests ?? NO_LEAVE,
    calendarPreferences: preferences.data ?? DEFAULT_CALENDAR_SETTINGS,
    eventsError: message(events.error),
    leaveError: message(leave.error),
    preferencesError: message(preferences.error),
    preferencesLoading: preferences.isPending,
    loading: events.isPending || leave.isLoading,
  };
}
