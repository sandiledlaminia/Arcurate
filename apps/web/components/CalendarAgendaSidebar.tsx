"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import {
  addCalendarDays,
  calendarEventOverlapsMonth,
  calendarItemCategoryLabel,
  calendarItemColor,
  calendarItemOnDate,
  countEmployeeLeaveDays,
  eventCategoryLabels,
  formatCalendarDate,
  fromDateKey,
  makeCalendarItems,
  toDateKey,
  type CalendarItem,
  type CalendarLeaveRequest,
} from "@/lib/calendar";
import type { CalendarEvent } from "@/domain/calendar/events";
import type { CalendarSettings } from "@/domain/companies/settings";
import { useTodayDateKey } from "@/hooks/useCalendarAgenda";
import { useHolidayEvents } from "@/hooks/useHolidayEvents";

type CalendarAgendaSidebarProps = {
  scope: "admin" | "employee";
  events: CalendarEvent[];
  leaveRequests: CalendarLeaveRequest[];
  calendarPreferences: CalendarSettings;
  loading: boolean;
  eventsError: string;
  leaveError: string;
  showLeave?: boolean; // false when this person may not see leave
  preferencesError: string;
  selectedDate?: string;
  onSelectDate?: (date: string) => void;
};

function AgendaItem({
  item,
  dateLabel,
  onSelect,
}: {
  item: CalendarItem;
  dateLabel?: string;
  onSelect?: (date: string) => void;
}) {
  return (
    <div className="flex gap-3 border-b border-line py-3 last:border-b-0">
      <span
        className={`mt-0.5 h-10 w-1 shrink-0 border-l-4 ${calendarItemColor(item)}`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm font-medium">{item.title}</p>
          {item.kind === "leave" && (
            <span
              className={`border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                item.status === "approved" ? "tone-ok" : "text-muted"
              }`}
            >
              {item.status}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">
          {dateLabel ??
            (item.startDate === item.endDate
              ? formatCalendarDate(item.startDate)
              : `${formatCalendarDate(item.startDate, {
                  day: "numeric",
                  month: "short",
                })} – ${formatCalendarDate(item.endDate)}`)}
          {" · "}
          {calendarItemCategoryLabel(item)}
        </p>
        {item.kind === "event" && item.description && (
          <p className="mt-2 whitespace-pre-wrap text-xs text-muted">
            {item.description}
          </p>
        )}
        {onSelect && (
          <button
            type="button"
            className="mt-2 text-xs font-medium text-main underline underline-offset-2"
            onClick={() => onSelect(item.startDate)}
          >
            Show agenda
          </button>
        )}
      </div>
    </div>
  );
}

export default function CalendarAgendaSidebar({
  scope,
  events,
  leaveRequests,
  calendarPreferences,
  loading,
  eventsError,
  leaveError,
  showLeave = true,
  preferencesError,
  selectedDate: selectedDateProp,
  onSelectDate,
}: CalendarAgendaSidebarProps) {
  const todayKey = useTodayDateKey();
  const [selectedDateOverride, setSelectedDateOverride] = useState<string | null>(
    null
  );
  const selectedDate =
    selectedDateProp ?? selectedDateOverride ?? todayKey;
  const month = selectedDate ? fromDateKey(selectedDate) : null;
  const holidays = useHolidayEvents(calendarPreferences.countryCode, month?.getFullYear() ?? null);
  const allEvents = useMemo(() => [...events, ...holidays.events], [events, holidays.events]);
  const items = useMemo(
    () => makeCalendarItems(allEvents, leaveRequests),
    [allEvents, leaveRequests]
  );
  const selectedDayItems = useMemo(
    () =>
      items
        .filter((item) => calendarItemOnDate(item, selectedDate))
        .sort((a, b) => {
          if (a.kind !== b.kind) return a.kind === "leave" ? -1 : 1;
          return a.title.localeCompare(b.title);
        }),
    [items, selectedDate]
  );
  const upcomingItems = useMemo(() => {
    if (!todayKey) return [];
    const lastDay = toDateKey(addCalendarDays(fromDateKey(todayKey), 6));
    return items
      .filter((item) => item.startDate <= lastDay && item.endDate >= todayKey)
      .sort((a, b) => {
        const aDate = a.startDate < todayKey ? todayKey : a.startDate;
        const bDate = b.startDate < todayKey ? todayKey : b.startDate;
        if (aDate !== bDate) return aDate.localeCompare(bDate);
        if (a.kind !== b.kind) return a.kind === "leave" ? -1 : 1;
        return a.title.localeCompare(b.title);
      })
      .slice(0, 6);
  }, [items, todayKey]);
  const monthStats = useMemo(() => {
    if (!month) return null;
    const leaveDays = countEmployeeLeaveDays(
      leaveRequests,
      month,
      calendarPreferences.includeWeekendsInLeaveDayCount
    );
    return {
      leaveDays,
      companyEvents: allEvents.filter(
        (event) =>
          event.category === "company" && calendarEventOverlapsMonth(event, month)
      ).length,
      holidays: allEvents.filter(
        (event) =>
          event.category === "holiday" && calendarEventOverlapsMonth(event, month)
      ).length,
      training: allEvents.filter(
        (event) =>
          event.category === "training" && calendarEventOverlapsMonth(event, month)
      ).length,
    };
  }, [allEvents, leaveRequests, month, calendarPreferences]);

  function selectDate(date: string) {
    if (onSelectDate) onSelectDate(date);
    else setSelectedDateOverride(date);
  }

  const monthLabel =
    month?.toLocaleDateString("en", { month: "long", year: "numeric" }) ?? "";
  const isDateControlled = selectedDateProp !== undefined;
  const manageLink = scope === "admin" ? "/dashboard/calendar" : "/portal/leave";
  const manageLabel = scope === "admin" ? "Open calendar" : "Manage my leave";

  return (
    <aside className="space-y-4">
      {(eventsError || leaveError || preferencesError || holidays.error) && (
        <div role="alert" className="space-y-1 border border-line bg-surface p-4 text-xs">
          {eventsError && (
            <p className="text-danger">Could not load events: {eventsError}</p>
          )}
          {holidays.error && <p className="text-danger">Could not load holidays: {holidays.error}</p>}
          {leaveError && (
            <p className="text-danger">
              Could not load leave days: {leaveError}
            </p>
          )}
          {calendarPreferences.countryCode && <p className="text-xs text-muted">Public holiday data: <a className="underline" href="https://date.nager.at">Nager.Date</a>; Mauritius: <a className="underline" href="https://openworkdays.com">OpenWorkdays</a> (<a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>). Verify dates with local authorities.</p>}
          {preferencesError && (
            <p className="text-danger">
              Could not load calendar preferences: {preferencesError}
            </p>
          )}
        </div>
      )}

      <Card className="p-0">
        <div className="border-b border-line px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Selected day
              </p>
              {selectedDate && (
                <h3 className="mt-1 text-base font-semibold">
                  {formatCalendarDate(selectedDate, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </h3>
              )}
            </div>
            {!isDateControlled && selectedDate && (
              <input
                type="date"
                aria-label="Choose agenda date"
                value={selectedDate}
                onChange={(event) => selectDate(event.target.value)}
                className="field w-36 min-w-0 px-2 text-xs"
              />
            )}
          </div>
        </div>
        <div className="px-4">
          {(loading || holidays.loading) && (
            <div className="flex justify-center py-4">
              <SegmentedLoadingIndicator
                label="Loading the agenda"
                segmentSize={6}
              />
            </div>
          )}
          {!loading && !holidays.loading && selectedDayItems.length === 0 && (
            <p className="py-5 text-sm text-muted">
              No events or leave scheduled for this day.
            </p>
          )}
          {selectedDayItems.map((item) => (
            <AgendaItem key={`${item.kind}-${item.id}`} item={item} />
          ))}
        </div>
      </Card>

      <Card className="p-0">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Next 7 days
            </p>
            <h3 className="mt-1 text-base font-semibold">
              Upcoming events &amp; holidays
            </h3>
          </div>
          <span className="border border-line px-2 py-1 text-xs text-muted">
            {upcomingItems.length}
          </span>
        </div>
        <div className="px-4">
          {(loading || holidays.loading) && (
            <div className="flex justify-center py-4">
              <SegmentedLoadingIndicator
                label="Loading upcoming items"
                segmentSize={6}
              />
            </div>
          )}
          {!loading && !holidays.loading && upcomingItems.length === 0 && (
            <p className="py-5 text-sm text-muted">
              Nothing scheduled in the next 7 days.
            </p>
          )}
          {upcomingItems.map((item) => {
            const firstUpcomingDay =
              item.startDate < todayKey ? todayKey : item.startDate;
            const tomorrowKey = toDateKey(addCalendarDays(fromDateKey(todayKey), 1));
            const dayLabel =
              firstUpcomingDay === todayKey
                ? "Today"
                : firstUpcomingDay === tomorrowKey
                  ? "Tomorrow"
                  : formatCalendarDate(firstUpcomingDay, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    });
            return (
              <AgendaItem
                key={`${item.kind}-${item.id}`}
                item={item}
                dateLabel={dayLabel}
                onSelect={selectDate}
              />
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Monthly overview
            </p>
            <h3 className="mt-1 text-base font-semibold">{monthLabel}</h3>
          </div>
          <span className="border border-line px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-muted">
            By category
          </span>
        </div>
        {monthStats && (
          <div className="mt-4 space-y-3">
            {showLeave && (
              <div className="flex items-center justify-between border-l-2 border-l-blue-600 bg-page px-3 py-2">
                <div>
                  <p className="text-sm font-medium">
                    {scope === "employee" ? "My leave days" : "Employee leave days"}
                  </p>
                  <p className="text-xs text-muted">
                    {monthStats.leaveDays.approved} approved ·{" "}
                    {monthStats.leaveDays.pending} pending
                  </p>
                  <p className="text-xs text-muted">
                    {calendarPreferences.includeWeekendsInLeaveDayCount
                      ? "Calendar days"
                      : "Weekdays only"}
                  </p>
                </div>
                <span className="text-xl font-semibold">
                  {monthStats.leaveDays.total}
                </span>
              </div>
            )}
            <div className="space-y-2">
              {[
                {
                  label: eventCategoryLabels.company,
                  count: monthStats.companyEvents,
                  color: "bg-violet-600",
                },
                {
                  label: eventCategoryLabels.holiday,
                  count: monthStats.holidays,
                  color: "bg-rose-500",
                },
                {
                  label: eventCategoryLabels.training,
                  count: monthStats.training,
                  color: "bg-cyan-600",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="flex items-center gap-2 text-muted">
                    <span className={`h-2 w-2 ${item.color}`} aria-hidden="true" />
                    {item.label}
                  </span>
                  <span className="font-medium text-main">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <Link
          href={manageLink}
          className="mt-4 inline-block text-xs font-medium text-main underline underline-offset-2"
        >
          {manageLabel} →
        </Link>
      </Card>
    </aside>
  );
}
