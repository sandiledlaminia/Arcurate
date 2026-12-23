// Public holidays, from free public websites. Answers are kept for a day.

import { findCountry, findHolidaySource } from "../../domain/countries/countries";
import { Problem } from "../../domain/errors";

export type PublicHoliday = { date: string; name: string };

export async function loadPublicHolidays(countryCode: string, yearText: string): Promise<PublicHoliday[]> {
  const country = findCountry(countryCode);
  const year = Number(yearText);
  if (!country || !/^\d{4}$/.test(yearText) || year < 1900 || year > 2100) {
    throw new Problem("invalid", "invalid_input", "Choose a supported country and year.");
  }
  const source = findHolidaySource(country.code);
  if (source && (year < source.from || year > source.to)) {
    throw new Problem(
      "invalid",
      "year_not_covered",
      `${country.name} holidays are available for ${source.from}–${source.to} only.`
    );
  }

  const url = source
    ? `https://openworkdays.com/api/v1/${country.code.toLowerCase()}/${year}.json`
    : `https://date.nager.at/api/v3/PublicHolidays/${year}/${country.code}`;
  try {
    const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Holiday provider returned ${response.status}.`);
    return readHolidays(await response.json(), country.code, year, source !== null);
  } catch (error) {
    console.error("Could not load public holidays:", error);
    throw new Problem("unavailable", "holidays_unavailable", "Could not load public holidays. Try again later.");
  }
}

// The two sources use different formats. Anything unexpected is refused, so a
// wrong answer can never mark people as off work.
function readHolidays(payload: unknown, country: string, year: number, isOpenWorkdays: boolean): PublicHoliday[] {
  if (isOpenWorkdays && (!payload || typeof payload !== "object"
    || !("code" in payload) || payload.code !== country || !("year" in payload) || payload.year !== year)) {
    throw new Error("Holiday provider returned data for a different country or year.");
  }
  const records: unknown = isOpenWorkdays && payload && typeof payload === "object" && "holidays" in payload
    ? payload.holidays
    : payload;
  if (!Array.isArray(records)) throw new Error("Holiday provider returned invalid data.");

  const holidays: PublicHoliday[] = [];
  for (const item of records) {
    if (!item || typeof item !== "object" || typeof item.date !== "string" || !item.date.startsWith(`${year}-`)
      || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) throw new Error("Holiday provider returned an invalid date.");
    const parsed = new Date(`${item.date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== item.date) {
      throw new Error("Holiday provider returned an invalid date.");
    }
    if (!isOpenWorkdays && item.countryCode !== country) throw new Error("Holiday provider returned a different country.");
    if (!isOpenWorkdays && item.global !== true) continue;
    const name = isOpenWorkdays ? item.name : item.localName;
    if (typeof name !== "string" || !name.trim()) throw new Error("Holiday provider returned an invalid name.");
    holidays.push({ date: item.date, name: `${name}${item.estimated === true ? " (estimated)" : ""}` });
  }
  if (!holidays.length) throw new Error("No national holiday data was returned.");
  return holidays;
}
