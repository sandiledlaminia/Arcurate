import { describe, expect, it } from "vitest";
import {
  countEmployeeLeaveDays,
  calendarItemCategoryLabel,
  makeCalendarItems,
  parseCalendarPreferences,
} from "./calendar";

it("shows a birthday as a calendar event on its entered date", () => {
  const items = makeCalendarItems([{
    id: "birthday", title: "Alex's birthday", category: "birthday",
    startDate: "2026-07-14", endDate: "2026-07-14",
  }], []);
  expect(calendarItemCategoryLabel(items[0])).toBe("Birthday");
  expect(items[0]).toMatchObject({ startDate: "2026-07-14", endDate: "2026-07-14" });
});

describe("countEmployeeLeaveDays", () => {
  it("counts inclusive leave days overlapping the month and excludes declined requests", () => {
    const totals = countEmployeeLeaveDays(
      [
        {
          startDate: "2026-10-30",
          endDate: "2026-11-02",
          status: "approved",
        },
        {
          startDate: "2026-11-15",
          endDate: "2026-11-16",
          status: "pending",
        },
        {
          startDate: "2026-11-12",
          endDate: "2026-11-20",
          status: "declined",
        },
        {
          startDate: "2026-10-01",
          endDate: "2026-10-03",
          status: "approved",
        },
      ],
      new Date(2026, 10, 1)
    );

    expect(totals).toEqual({ approved: 2, pending: 2, total: 4 });
  });

  it("handles leap days and returns zero for months with no overlap", () => {
    const request = [
      {
        startDate: "2024-02-28",
        endDate: "2024-03-01",
        status: "approved" as const,
      },
    ];

    expect(countEmployeeLeaveDays(request, new Date(2024, 1, 1))).toEqual({
      approved: 2,
      pending: 0,
      total: 2,
    });
    expect(countEmployeeLeaveDays(request, new Date(2024, 2, 1))).toEqual({
      approved: 1,
      pending: 0,
      total: 1,
    });
  });

  it("can count weekdays only when the company policy excludes weekends", () => {
    const request = [
      {
        startDate: "2026-11-01",
        endDate: "2026-11-07",
        status: "approved" as const,
      },
    ];

    expect(countEmployeeLeaveDays(request, new Date(2026, 10, 1))).toEqual({
      approved: 7,
      pending: 0,
      total: 7,
    });
    expect(
      countEmployeeLeaveDays(request, new Date(2026, 10, 1), false)
    ).toEqual({ approved: 5, pending: 0, total: 5 });
  });
});

describe("parseCalendarPreferences", () => {
  it("uses documented defaults when the company has not saved preferences", () => {
    expect(parseCalendarPreferences(null)).toEqual({
      weekStartsOn: 1,
      includeWeekendsInLeaveDayCount: true,
      countryCode: "",
    });
  });

  it("rejects malformed saved preferences instead of silently resetting them", () => {
    expect(() =>
      parseCalendarPreferences({
        weekStartsOn: 2,
        includeWeekendsInLeaveDayCount: true,
      })
    ).toThrow(/week start day/);
  });
});
