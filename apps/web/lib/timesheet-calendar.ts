export type CalendarCell = { day: string; inMonth: boolean };

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function monthOf(day: string): string {
  return day.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

// Monday-first grid of whole weeks covering the month (YYYY-MM).
export function monthGrid(month: string): CalendarCell[] {
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const weeks = Math.ceil((offset + length) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const date = new Date(Date.UTC(year, number - 1, index - offset + 1));
    const key = date.toISOString().slice(0, 10);
    return { day: key, inMonth: monthOf(key) === month };
  });
}

export function submittedDays(entries: { day: string }[]): Set<string> {
  return new Set(entries.filter((entry) => dayPattern.test(entry.day)).map((entry) => entry.day));
}
