import type { z } from "zod";
import { timesheetSchema } from "@/domain/attendance/timesheet";
import { requireDay } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { saveOwnTimesheet } from "@/server/attendance/attendance";

// Saves an employee's hours for a day. Saving again replaces them.
export const PUT = apiRoute<{ day: string }, z.infer<typeof timesheetSchema>>(
  { permission: "own.timesheets.update", body: timesheetSchema },
  ({ tx, actor, params, body }) => saveOwnTimesheet(tx, actor, requireDay(params.day), body.hours)
);
