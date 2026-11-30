import { isSADCCountry } from "../../../lib/holidays";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const country = params.get("country") ?? "";
  const yearText = params.get("year") ?? "";
  const year = Number(yearText);
  if (!isSADCCountry(country) || !/^\d{4}$/.test(yearText) || year < 1900 || year > 2100) {
    return Response.json({ error: "Choose a supported country and year." }, { status: 400 });
  }
  if (country === "MU" && (year < 2024 || year > 2030)) {
    return Response.json({ error: "Mauritius holidays are available for 2024–2030 only." }, { status: 422 });
  }
  const url = country === "MU"
    ? `https://openworkdays.com/api/v1/mu/${year}.json`
    : `https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`;
  try {
    const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Holiday provider returned ${response.status}.`);
    const payload: unknown = await response.json();
    if (country === "MU" && (!payload || typeof payload !== "object"
      || !("code" in payload) || payload.code !== country || !("year" in payload) || payload.year !== year)) {
      throw new Error("Holiday provider returned data for a different country or year.");
    }
    const records: unknown = country === "MU" && payload && typeof payload === "object" && "holidays" in payload ? payload.holidays : payload;
    if (!Array.isArray(records)) throw new Error("Holiday provider returned invalid data.");
    const holidays: { date: string; name: string }[] = [];
    for (const item of records) {
      if (!item || typeof item !== "object" || typeof item.date !== "string" || !item.date.startsWith(`${year}-`)
        || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) throw new Error("Holiday provider returned an invalid date.");
      const parsed = new Date(`${item.date}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== item.date) {
        throw new Error("Holiday provider returned an invalid date.");
      }
      if (country !== "MU" && item.countryCode !== country) throw new Error("Holiday provider returned a different country.");
      if (country !== "MU" && item.global !== true) continue;
      const name = country === "MU" ? item.name : item.localName;
      if (typeof name !== "string" || !name.trim()) throw new Error("Holiday provider returned an invalid name.");
      holidays.push({ date: item.date, name: `${name}${item.estimated === true ? " (estimated)" : ""}` });
    }
    if (!holidays.length) throw new Error("No national holiday data was returned.");
    return Response.json({ holidays }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (error) {
    console.error("Could not load public holidays:", error);
    return Response.json({ error: "Could not load public holidays. Try again later." }, { status: 502 });
  }
}
