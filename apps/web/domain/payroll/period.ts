// Works with pay months written as "2026-12".

export function movePeriod(period: string, by: number): string {
  const [year, month] = period.split("-").map(Number);
  const months = year * 12 + (month - 1) + by;
  return `${String(Math.floor(months / 12)).padStart(4, "0")}-${String((months % 12) + 1).padStart(2, "0")}`;
}

// The month a new payroll is for: the one after the last finished month, or
// this month if none is finished. It never starts from a month in the future.
export function nextPeriodToRun(finished: string[], currentPeriod: string): string {
  const past = finished.filter((period) => period <= currentPeriod).sort();
  let period = past.at(-1) ?? currentPeriod;
  while (finished.includes(period)) period = movePeriod(period, 1);
  return period;
}
