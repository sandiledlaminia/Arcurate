import { asc, eq } from "drizzle-orm";
import type { CalendarEvent, NewEvent } from "../../domain/calendar/events";
import type { Actor } from "../../domain/permissions/permissions";
import { calendarEvents } from "../db/schema";
import type { Transaction } from "../db/transaction";

const columns = {
  id: calendarEvents.id,
  title: calendarEvents.title,
  category: calendarEvents.category,
  startDate: calendarEvents.startDate,
  endDate: calendarEvents.endDate,
  description: calendarEvents.description,
};

export function listEvents(tx: Transaction, actor: Actor): Promise<CalendarEvent[]> {
  return tx
    .select(columns)
    .from(calendarEvents)
    .where(eq(calendarEvents.companyId, actor.companyId))
    .orderBy(asc(calendarEvents.startDate), asc(calendarEvents.id));
}

export async function createEvent(tx: Transaction, actor: Actor, input: NewEvent): Promise<CalendarEvent> {
  const [event] = await tx
    .insert(calendarEvents)
    .values({ companyId: actor.companyId, createdBy: actor.uid, ...input })
    .returning(columns);
  return event;
}
