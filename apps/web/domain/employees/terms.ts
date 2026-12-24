// Job and pay history. Each entry applies from its date until the next one.

import { z } from "zod";
import { jobTitleSchema, salarySchema } from "./employee";

export type DatedTerms = { validFrom: string; createdAt?: Date };

// Oldest first. An entry added later for the same day is a correction, so it
// replaces the earlier one.
function inOrder<T extends DatedTerms>(terms: T[]): T[] {
  const sorted = [...terms].sort((a, b) =>
    a.validFrom.localeCompare(b.validFrom) || (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
  return sorted.filter((entry, index) => sorted[index + 1]?.validFrom !== entry.validFrom);
}

// The terms in force on a day (YYYY-MM-DD). If none had started yet, this
// returns the earliest, so a new employee's future salary still shows.
export function termsOn<T extends DatedTerms>(terms: T[], day: string): T | undefined {
  const ordered = inOrder(terms);
  return ordered.filter((entry) => entry.validFrom <= day).at(-1) ?? ordered[0];
}

export function termsHistory<T extends DatedTerms>(terms: T[]): T[] {
  return inOrder(terms).reverse();
}

export const newTermsSchema = z.strictObject({
  validFrom: z.iso.date("Enter a valid date."),
  jobTitle: jobTitleSchema,
  basicSalaryMinor: salarySchema,
});
export type NewTerms = z.infer<typeof newTermsSchema>;

// As the API returns them, newest first.
export type EmploymentTerms = NewTerms & { currency: string };
