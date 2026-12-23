import { randomUUID } from "node:crypto";
import { errorResponse } from "@/server/api/errors";
import { loadPublicHolidays } from "@/server/calendar/holidays";

// GET /api/v1/holidays?country=SZ&year=2027. Open to everyone: public holidays
// are public, and this never touches the database.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const holidays = await loadPublicHolidays(params.get("country") ?? "", params.get("year") ?? "");
    return Response.json({ holidays }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (error) {
    return errorResponse(error, randomUUID());
  }
}
