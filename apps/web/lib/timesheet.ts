export function parseTimesheetHours(value: string): number | null {
  if (!/^(?:\d{1,2})(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const hours = Number(value);
  return hours >= 0 && hours <= 24 ? hours : null;
}
