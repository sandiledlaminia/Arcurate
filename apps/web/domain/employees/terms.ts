// Job and pay history. Each entry applies from its date until the next one.

export type DatedTerms = { validFrom: string };

// The terms in force on a day (YYYY-MM-DD). If none had started yet, this
// returns the earliest, so a new employee's future salary still shows.
export function termsOn<T extends DatedTerms>(terms: T[], day: string): T | undefined {
  const ordered = [...terms].sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  return ordered.filter((entry) => entry.validFrom <= day).at(-1) ?? ordered[0];
}
