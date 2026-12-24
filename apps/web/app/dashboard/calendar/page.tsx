"use client";

import {
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Field, buttonPrimary, buttonSecondary } from "@/components/ui";
import { useRefreshApiData } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api";
import CalendarAgendaSidebar from "@/components/CalendarAgendaSidebar";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import { Plus, X } from "lucide-react";
import ScreenLoading from "@/components/ScreenLoading";
import {
  addCalendarDays,
  calendarItemCategoryLabel,
  calendarItemColor,
  formatCalendarDate,
  fromDateKey,
  makeCalendarItems,
  toDateKey,
} from "@/lib/calendar";
import type { EventCategory } from "@/domain/calendar/events";
import { useCalendarAgenda, useTodayDateKey } from "@/hooks/useCalendarAgenda";
import { useHolidayEvents } from "@/hooks/useHolidayEvents";

function CalendarLegend() {
  const items = [
    { label: "Approved leave", color: "bg-blue-600" },
    { label: "Pending leave", color: "bg-amber-500" },
    { label: "Company event", color: "bg-violet-600" },
    { label: "Public holiday", color: "bg-rose-500" },
    { label: "Training", color: "bg-cyan-600" },
    { label: "Birthday", color: "bg-pink-600" },
  ];

  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line px-4 py-3">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-2 text-xs text-muted">
          <span className={`h-2.5 w-2.5 ${item.color}`} aria-hidden="true" />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export default function CalendarPage() {
  const todayKey = useTodayDateKey();
  const refreshApiData = useRefreshApiData();
  const [selectedDateOverride, setSelectedDateOverride] = useState<string | null>(
    null
  );
  const [view, setView] = useState<"month" | "week">("month");
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventCategory, setEventCategory] = useState<EventCategory>("company");
  const [eventStart, setEventStart] = useState("");
  const [eventEnd, setEventEnd] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const {
    events,
    leaveRequests,
    loading: agendaLoading,
    eventsError,
    leaveError,
    showLeave,
    calendarPreferences,
    preferencesError,
    preferencesLoading,
  } = useCalendarAgenda("company");

  const selectedDate = selectedDateOverride ?? todayKey;
  const visibleMonth = selectedDate ? fromDateKey(selectedDate) : null;
  const holidays = useHolidayEvents(calendarPreferences.countryCode, visibleMonth?.getFullYear() ?? null);
  const calendarItems = useMemo(
    () => makeCalendarItems([...events, ...holidays.events], leaveRequests),
    [events, holidays.events, leaveRequests]
  );

  const visibleDates = useMemo(() => {
    if (!selectedDate || !visibleMonth) return [];
    if (view === "week") {
      const selected = fromDateKey(selectedDate);
      const weekOffset =
        (selected.getDay() - calendarPreferences.weekStartsOn + 7) % 7;
      const weekStart = addCalendarDays(selected, -weekOffset);
      return Array.from({ length: 7 }, (_, index) =>
        toDateKey(addCalendarDays(weekStart, index))
      );
    }

    const monthStart = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth(),
      1,
      12
    );
    const weekOffset =
      (monthStart.getDay() - calendarPreferences.weekStartsOn + 7) % 7;
    const gridStart = addCalendarDays(monthStart, -weekOffset);
    // Only as many weeks as this month needs: four, five or six.
    const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
    const weeks = Math.ceil((weekOffset + daysInMonth) / 7);
    return Array.from({ length: weeks * 7 }, (_, index) =>
      toDateKey(addCalendarDays(gridStart, index))
    );
  }, [selectedDate, view, visibleMonth, calendarPreferences.weekStartsOn]);
  const itemsByDate = useMemo(() => {
    const result = new Map(
      visibleDates.map((date) => [date, [] as typeof calendarItems])
    );
    for (const item of calendarItems) {
      for (const date of visibleDates) {
        if (item.startDate <= date && date <= item.endDate) {
          result.get(date)?.push(item);
        }
      }
    }
    return result;
  }, [calendarItems, visibleDates]);

  function selectDate(date: string) {
    setSelectedDateOverride(date);
  }

  function navigateCalendar(direction: -1 | 1) {
    if (!selectedDate || !visibleMonth) return;
    if (view === "week") {
      const nextDate = toDateKey(
        addCalendarDays(fromDateKey(selectedDate), direction * 7)
      );
      selectDate(nextDate);
      return;
    }

    const nextMonth = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + direction,
      1
    );
    selectDate(toDateKey(nextMonth));
  }

  function openEventDialog() {
    const initialDate = selectedDate || todayKey;
    setEventTitle("");
    setEventCategory("company");
    setEventStart(initialDate);
    setEventEnd(initialDate);
    setEventDescription("");
    setSaveError("");
    setEventDialogOpen(true);
  }

  async function handleCreateEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingEvent) return;
    if (!eventTitle.trim()) {
      setSaveError("Enter an event title.");
      return;
    }
    if (!eventStart || !eventEnd || eventStart > eventEnd) {
      setSaveError("Choose a valid date range.");
      return;
    }

    setSaveError("");
    setSavingEvent(true);
    try {
      await api("/calendar-events", "POST", {
        title: eventTitle,
        category: eventCategory,
        startDate: eventStart,
        endDate: eventEnd,
        description: eventDescription,
      });
      await refreshApiData("/calendar-events");
      selectDate(eventStart);
      setEventDialogOpen(false);
    } catch (error) {
      setSaveError(errorMessage(error, "Could not add this event."));
    } finally {
      setSavingEvent(false);
    }
  }

  if (preferencesLoading || !selectedDate || !visibleMonth) {
    return <ScreenLoading label="Loading your calendar" />;
  }

  const monthLabel = visibleMonth.toLocaleDateString("en", {
    month: "long",
    year: "numeric",
  });
  const calendarTitle =
    view === "month"
      ? monthLabel
      : `${formatCalendarDate(visibleDates[0], {
          day: "numeric",
          month: "short",
        })} – ${formatCalendarDate(visibleDates[6], {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}`;
  const weekdays =
    calendarPreferences.weekStartsOn === 0
      ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const calendarLoading = agendaLoading;

  return (
    <main className="page">
      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="ui-panel flex min-w-0 flex-col border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-4 py-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="joined flex items-center">
                <button
                  type="button"
                  aria-label={view === "month" ? "Previous month" : "Previous week"}
                  onClick={() => navigateCalendar(-1)}
                  className={`${buttonSecondary} min-h-10 px-3`}
                >
                  <span aria-hidden="true">←</span>
                </button>
                <button
                  type="button"
                  aria-label={view === "month" ? "Next month" : "Next week"}
                  onClick={() => navigateCalendar(1)}
                  className={`${buttonSecondary} min-h-10 border-l-0 px-3`}
                >
                  <span aria-hidden="true">→</span>
                </button>
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-lg font-semibold">{calendarTitle}</h3>
                {(calendarLoading || holidays.loading) && <p className="text-xs text-muted">Loading…</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => selectDate(todayKey)}
                className={`${buttonSecondary} min-h-10 px-3`}
              >
                Today
              </button>
              <div className="flex border border-line p-0.5" aria-label="Calendar view">
                {(["month", "week"] as const).map((calendarView) => (
                  <button
                    key={calendarView}
                    type="button"
                    aria-pressed={view === calendarView}
                    onClick={() => setView(calendarView)}
                    className={`min-h-9 px-3 text-xs font-medium capitalize ${
                      view === calendarView
                        ? "bg-accent text-[var(--on-accent)]"
                        : "text-muted hover-tint"
                    }`}
                  >
                    {calendarView}
                  </button>
                ))}
              </div>
              <button type="button" className={`${buttonPrimary} min-h-10 px-4`} onClick={openEventDialog}>
                <Plus size={16} aria-hidden="true" />
                Add event
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-line bg-page">
            {weekdays.map((weekday) => (
              <div
                key={weekday}
                className="border-r border-line px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-muted last:border-r-0 sm:px-2 sm:text-xs"
              >
                {weekday}
              </div>
            ))}
          </div>

          <div className="grid flex-1 auto-rows-fr grid-cols-7">
            {visibleDates.map((date) => {
              const dateObject = fromDateKey(date);
              const inCurrentMonth =
                dateObject.getMonth() === visibleMonth.getMonth() &&
                dateObject.getFullYear() === visibleMonth.getFullYear();
              const isSelected = date === selectedDate;
              const isToday = date === todayKey;
              const dayItems = itemsByDate.get(date) ?? [];

              return (
                <button
                  key={date}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${formatCalendarDate(date, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}${dayItems.length ? `, ${dayItems.length} calendar items` : ""}`}
                  onClick={() => selectDate(date)}
                  className={`square flex min-h-20 flex-col border-b border-r border-line p-1.5 text-left transition-colors hover-tint sm:min-h-[6.5rem] sm:p-2 ${
                    isSelected
                      ? "bg-tint ring-1 ring-inset ring-[var(--accent)]"
                      : "bg-surface"
                  }`}
                >
                  <span
                    className={`mb-1 flex h-6 w-6 items-center justify-center text-xs ${
                      isToday
                        ? "bg-accent font-semibold text-[var(--on-accent)]"
                        : isSelected
                          ? "font-semibold text-main"
                          : inCurrentMonth
                            ? "text-main"
                            : "text-muted opacity-60"
                    }`}
                  >
                    {dateObject.getDate()}
                  </span>
                  <span className="flex w-full flex-col gap-1">
                    {dayItems.slice(0, 3).map((item) => (
                      <span
                        key={`${item.kind}-${item.id}`}
                        title={`${item.title} · ${calendarItemCategoryLabel(item)}`}
                        className="ui-panel flex items-center gap-1 bg-page px-1 py-0.5 text-[10px] leading-4 text-main sm:px-1.5 sm:text-xs"
                      >
                        <span className={`h-1.5 w-1.5 shrink-0 ${calendarItemColor(item)}`} aria-hidden="true" />
                        <span className="truncate">{item.title}</span>
                      </span>
                    ))}
                    {dayItems.length > 3 && (
                      <span className="truncate px-1 text-[9px] text-muted sm:px-1.5">
                        +{dayItems.length - 3} more
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <CalendarLegend />
        </section>

        <CalendarAgendaSidebar
          scope="admin"
          events={events}
          leaveRequests={leaveRequests}
          calendarPreferences={calendarPreferences}
          loading={calendarLoading}
          eventsError={eventsError}
          leaveError={leaveError}
          showLeave={showLeave}
          preferencesError={preferencesError}
          selectedDate={selectedDate}
          onSelectDate={selectDate}
        />
      </div>

      {eventDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingEvent) {
              setEventDialogOpen(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-calendar-event-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-line bg-surface p-5 text-main sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="add-calendar-event-title" className="text-lg font-semibold">Add an event</h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setEventDialogOpen(false)}
                disabled={savingEvent}
                className="flex h-8 w-8 items-center justify-center text-muted hover-tint"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="space-y-4">
              <Field label="Event title">
                <input
                  className="field"
                  value={eventTitle}
                  onChange={(event) => setEventTitle(event.target.value)}
                  maxLength={120}
                  required
                />
              </Field>
              <Field label="Category">
                <select
                  className="field"
                  value={eventCategory}
                  onChange={(event) =>
                    setEventCategory(event.target.value as EventCategory)
                  }
                >
                  <option value="company">Company event</option>
                  <option value="holiday">Public holiday</option>
                  <option value="training">Training</option>
                  <option value="birthday">Birthday</option>
                </select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Start date">
                  <input
                    className="field"
                    type="date"
                    value={eventStart}
                    onChange={(event) => setEventStart(event.target.value)}
                    required
                  />
                </Field>
                <Field label="End date">
                  <input
                    className="field"
                    type="date"
                    min={eventStart || undefined}
                    value={eventEnd}
                    onChange={(event) => setEventEnd(event.target.value)}
                    required
                  />
                </Field>
              </div>
              <Field label="Description (optional)">
                <textarea
                  className="field min-h-24"
                  value={eventDescription}
                  onChange={(event) => setEventDescription(event.target.value)}
                  maxLength={500}
                />
              </Field>
              {saveError && (
                <p role="alert" className="text-sm text-danger">
                  {saveError}
                </p>
              )}
              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  className={buttonSecondary}
                  onClick={() => setEventDialogOpen(false)}
                  disabled={savingEvent}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={buttonPrimary}
                  disabled={savingEvent}
                >
                  {savingEvent ? (
                    <span className="inline-flex items-center gap-2">
                      <SegmentedLoadingIndicator label="Adding calendar event" segmentSize={3} />
                      Adding...
                    </span>
                  ) : (
                    "Add event"
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
