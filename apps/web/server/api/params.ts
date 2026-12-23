import { z } from "zod";
import { Problem } from "../../domain/errors";

// A badly formed ID cannot match anything, so it is simply "not found".
export function requireId(value: string, notFound: string): string {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new Problem("not_found", "not_found", notFound);
  return parsed.data;
}

export const periodSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Choose a valid month.");

export function requirePeriod(value: string): string {
  const parsed = periodSchema.safeParse(value);
  if (!parsed.success) throw new Problem("invalid", "invalid_period", "Choose a valid month.");
  return parsed.data;
}

export function requireDay(value: string): string {
  const parsed = z.iso.date().safeParse(value);
  if (!parsed.success) throw new Problem("invalid", "invalid_day", "Choose a valid date.");
  return parsed.data;
}
