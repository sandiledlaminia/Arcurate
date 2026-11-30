"use client";

import { useEffect, useState } from "react";
import type { CalendarEvent } from "@/lib/calendar";

type HolidayResult = { key: string; events: CalendarEvent[]; error: string };

export function useHolidayEvents(country: string, year: number | null) {
  const [result, setResult] = useState<HolidayResult | null>(null);
  const key = `${country}:${year}`;
  useEffect(() => {
    if (!country || !year) return;
    const controller = new AbortController();
    const years = [year - 1, year, year + 1].filter((value) =>
      value >= 1900 && value <= 2100 && (country !== "MU" || (value >= 2024 && value <= 2030) || value === year)
    );
    void Promise.all(years.map(async (value) => {
      const response = await fetch(`/api/holidays?country=${encodeURIComponent(country)}&year=${value}`, { signal: controller.signal });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string" ? payload.error : "Could not load holidays.");
      }
      if (!payload || typeof payload !== "object" || !("holidays" in payload) || !Array.isArray(payload.holidays)) throw new Error("Invalid holiday response.");
      return payload.holidays.map((item: unknown, index: number): CalendarEvent => {
        if (!item || typeof item !== "object" || !("date" in item) || typeof item.date !== "string"
          || !("name" in item) || typeof item.name !== "string") throw new Error("Invalid holiday response.");
        return { id: `public-${country}-${value}-${index}`, title: item.name, category: "holiday", startDate: item.date, endDate: item.date };
      });
    })).then((events) => setResult({ key, events: events.flat(), error: "" }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, events: [], error: error instanceof Error ? error.message : "Could not load holidays." });
      });
    return () => controller.abort();
  }, [country, year, key]);
  const current = result?.key === key ? result : null;
  return {
    events: current?.events ?? [],
    error: current?.error ?? "",
    loading: Boolean(country && year && !current),
  };
}
