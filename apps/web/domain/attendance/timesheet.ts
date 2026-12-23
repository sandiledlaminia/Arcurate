import { z } from "zod";

const HOURS_MESSAGE = "Choose a date and enter 0–24 hours with at most two decimal places.";

export const timesheetSchema = z.strictObject({
  hours: z
    .number(HOURS_MESSAGE)
    .min(0, HOURS_MESSAGE)
    .max(24, HOURS_MESSAGE)
    .refine((hours) => Math.abs(hours * 100 - Math.round(hours * 100)) < 1e-9, HOURS_MESSAGE),
});

export type Timesheet = { day: string; hours: number };

// Reads typed hours, such as "7.5". Returns null if they are not valid.
export function parseTimesheetHours(value: string): number | null {
  if (!/^(?:\d{1,2})(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const hours = Number(value);
  return hours >= 0 && hours <= 24 ? hours : null;
}
