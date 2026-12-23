import { Problem } from "@/domain/errors";
import { loadPublicHolidays } from "@/server/calendar/holidays";

// The old address, which the current mobile app calls. Remove it in phase 8.
// New code uses /api/v1/holidays.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const holidays = await loadPublicHolidays(params.get("country") ?? "", params.get("year") ?? "");
    return Response.json({ holidays }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    const status = error.code === "holidays_unavailable" ? 502 : error.code === "year_not_covered" ? 422 : 400;
    return Response.json({ error: error.message }, { status });
  }
}
