import { newEventSchema } from "@/domain/calendar/events";
import { apiRoute } from "@/server/api/route";
import { createEvent, listEvents } from "@/server/calendar/events";

export const GET = apiRoute({ permission: "calendar.read" }, async ({ tx, actor }) => ({
  events: await listEvents(tx, actor),
}));

export const POST = apiRoute({ permission: "calendar.create", body: newEventSchema }, ({ tx, actor, body }) =>
  createEvent(tx, actor, body));
