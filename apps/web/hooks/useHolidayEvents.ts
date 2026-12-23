"use client";

import { useQuery } from "@tanstack/react-query";
import type { CalendarEvent } from "@/domain/calendar/events";
import { findHolidaySource } from "@/domain/countries/countries";
import { api, errorMessage } from "@/lib/api";

const NONE: CalendarEvent[] = [];

async function loadYear(country: string, year: number): Promise<CalendarEvent[]> {
  const { holidays } = await api<{ holidays: { date: string; name: string }[] }>(
    `/holidays?country=${encodeURIComponent(country)}&year=${year}`
  );
  return holidays.map(({ date, name }, index) => ({
    id: `public-${country}-${year}-${index}`, title: name, category: "holiday", startDate: date, endDate: date,
  }));
}

// Public holidays for a year and the years on each side of it, so that moving
// past December or January shows them straight away.
export function useHolidayEvents(country: string, year: number | null) {
  const query = useQuery({
    queryKey: ["holidays", country, year],
    enabled: Boolean(country && year),
    staleTime: 24 * 60 * 60 * 1000, // they rarely change
    queryFn: async () => {
      const source = findHolidaySource(country);
      const years = [year! - 1, year!, year! + 1].filter((value) =>
        value === year || (value >= (source?.from ?? 1900) && value <= (source?.to ?? 2100)));
      return (await Promise.all(years.map((value) => loadYear(country, value)))).flat();
    },
  });
  return {
    events: query.data ?? NONE,
    error: query.error ? errorMessage(query.error, "Could not load holidays.") : "",
    loading: query.isLoading,
  };
}
