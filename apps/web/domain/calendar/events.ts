// What a valid company event looks like. Limits match firestore.rules.
import { z } from "zod";

const EVENT_CATEGORIES = ["company", "holiday", "training", "birthday"] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const newEventSchema = z
  .strictObject({
    title: z.string().trim().min(1, "Enter an event title.").max(120, "Use 120 characters or fewer."),
    category: z.enum(EVENT_CATEGORIES),
    startDate: z.iso.date("Choose a valid date range."),
    endDate: z.iso.date("Choose a valid date range."),
    description: z.string().trim().max(500, "Use 500 characters or fewer."),
  })
  .refine((event) => event.startDate <= event.endDate, "Choose a valid date range.");
export type NewEvent = z.infer<typeof newEventSchema>;

export type CalendarEvent = {
  id: string;
  title: string;
  category: EventCategory;
  startDate: string;
  endDate: string;
  description?: string;
};
