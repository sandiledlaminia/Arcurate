import { calendarSettingsSchema } from "@/domain/companies/settings";
import { apiRoute } from "@/server/api/route";
import { getCalendar, saveCalendar } from "@/server/companies/settings";

// Week start, weekend counting, and which public holidays to show.
export const GET = apiRoute({ permission: "settings.calendar.read" }, ({ tx, actor }) => getCalendar(tx, actor));

export const PUT = apiRoute({ permission: "settings.calendar.update", body: calendarSettingsSchema }, ({ tx, actor, body }) =>
  saveCalendar(tx, actor, body));
