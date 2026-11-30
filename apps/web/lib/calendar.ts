import { isSADCCountry } from "./holidays";

export type EventCategory = "company" | "holiday" | "training" | "birthday";
export type LeaveType = "annual" | "sick" | "other";
export type LeaveDayStatus = "pending" | "approved" | "declined";
export type CalendarPreferences = {
  weekStartsOn: 0 | 1;
  includeWeekendsInLeaveDayCount: boolean;
  countryCode: string;
};

export const DEFAULT_CALENDAR_PREFERENCES: CalendarPreferences = {
  weekStartsOn: 1,
  includeWeekendsInLeaveDayCount: true,
  countryCode: "",
};

export type CalendarEvent = {
  id: string;
  title: string;
  category: EventCategory;
  startDate: string;
  endDate: string;
  description?: string;
};

export type CalendarLeaveRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  status: LeaveDayStatus;
};

export type CalendarItem =
  | {
      kind: "leave";
      id: string;
      title: string;
      category: LeaveType;
      status: "pending" | "approved";
      startDate: string;
      endDate: string;
    }
  | {
      kind: "event";
      id: string;
      title: string;
      category: EventCategory;
      startDate: string;
      endDate: string;
      description?: string;
    };

export const leaveTypeLabels: Record<LeaveType, string> = {
  annual: "Annual leave",
  sick: "Sick leave",
  other: "Other leave",
};

export const eventCategoryLabels: Record<EventCategory, string> = {
  company: "Company event",
  holiday: "Public holiday",
  training: "Training",
  birthday: "Birthday",
};

export function parseCalendarPreferences(
  data: Record<string, unknown> | null
): CalendarPreferences {
  if (data === null) return { ...DEFAULT_CALENDAR_PREFERENCES };
  if (data.weekStartsOn !== 0 && data.weekStartsOn !== 1) {
    throw new Error("Saved calendar settings have an invalid week start day.");
  }
  if (typeof data.includeWeekendsInLeaveDayCount !== "boolean") {
    throw new Error("Saved calendar settings have an invalid leave-day policy.");
  }
  if ("countryCode" in data && (typeof data.countryCode !== "string"
      || (data.countryCode !== "" && !isSADCCountry(data.countryCode)))) {
    throw new Error("Saved calendar settings have an invalid country.");
  }
  return {
    weekStartsOn: data.weekStartsOn,
    includeWeekendsInLeaveDayCount: data.includeWeekendsInLeaveDayCount,
    countryCode: typeof data.countryCode === "string" ? data.countryCode : "",
  };
}

export function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function fromDateKey(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addCalendarDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function formatCalendarDate(
  value: string,
  options?: Intl.DateTimeFormatOptions
) {
  return fromDateKey(value).toLocaleDateString(
    "en-GB",
    options ?? { day: "numeric", month: "short", year: "numeric" }
  );
}

export function makeCalendarItems(
  events: CalendarEvent[],
  leaveRequests: CalendarLeaveRequest[]
): CalendarItem[] {
  const leaveItems: CalendarItem[] = leaveRequests
    .filter(
      (request): request is CalendarLeaveRequest & { status: "pending" | "approved" } =>
        request.status === "pending" || request.status === "approved"
    )
    .map((request) => ({
      kind: "leave",
      id: request.id,
      title: `${request.employeeName} · ${leaveTypeLabels[request.leaveType]}`,
      category: request.leaveType,
      status: request.status,
      startDate: request.startDate,
      endDate: request.endDate,
    }));

  const eventItems: CalendarItem[] = events.map((event) => ({
    kind: "event",
    ...event,
  }));
  return [...leaveItems, ...eventItems];
}

export function calendarItemColor(item: CalendarItem) {
  if (item.kind === "leave") {
    return item.status === "approved" ? "border-l-blue-600" : "border-l-amber-500";
  }
  if (item.category === "holiday") return "border-l-rose-500";
  if (item.category === "training") return "border-l-cyan-600";
  if (item.category === "birthday") return "border-l-pink-600";
  return "border-l-violet-600";
}

export function calendarItemCategoryLabel(item: CalendarItem) {
  if (item.kind === "leave") return leaveTypeLabels[item.category];
  return eventCategoryLabels[item.category];
}

export function calendarItemOnDate(item: CalendarItem, date: string) {
  return item.startDate <= date && date <= item.endDate;
}

export function calendarEventOverlapsMonth(event: CalendarEvent, month: Date) {
  const monthStart = toDateKey(new Date(month.getFullYear(), month.getMonth(), 1));
  const monthEnd = toDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  return event.startDate <= monthEnd && event.endDate >= monthStart;
}

export type LeaveDayRange = Pick<
  CalendarLeaveRequest,
  "startDate" | "endDate" | "status"
>;

function daysInMonthRange(
  startDate: string,
  endDate: string,
  month: Date,
  includeWeekends: boolean
) {
  const monthStart = `${month.getFullYear()}-${String(
    month.getMonth() + 1
  ).padStart(2, "0")}-01`;
  const monthEnd = `${month.getFullYear()}-${String(
    month.getMonth() + 1
  ).padStart(2, "0")}-${String(
    new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  ).padStart(2, "0")}`;
  const overlapStart = startDate > monthStart ? startDate : monthStart;
  const overlapEnd = endDate < monthEnd ? endDate : monthEnd;
  if (overlapStart > overlapEnd) return 0;

  const [startYear, startMonth, startDay] = overlapStart.split("-").map(Number);
  const [endYear, endMonth, endDay] = overlapEnd.split("-").map(Number);
  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);
  if (includeWeekends) return Math.floor((end - start) / 86_400_000) + 1;

  let weekdays = 0;
  for (let day = start; day <= end; day += 86_400_000) {
    const weekday = new Date(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) weekdays += 1;
  }
  return weekdays;
}

export function countEmployeeLeaveDays(
  requests: LeaveDayRange[],
  month: Date,
  includeWeekends = true
) {
  let approved = 0;
  let pending = 0;

  for (const request of requests) {
    if (request.status === "declined") continue;
    const days = daysInMonthRange(
      request.startDate,
      request.endDate,
      month,
      includeWeekends
    );
    if (request.status === "approved") approved += days;
    else pending += days;
  }

  return { approved, pending, total: approved + pending };
}
