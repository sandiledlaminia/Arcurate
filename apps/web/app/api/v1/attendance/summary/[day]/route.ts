import { requireDay } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { readDay, summarizeDay } from "@/server/attendance/summary";

// Everyone's attendance on one day.
export const GET = apiRoute<{ day: string }, undefined, Awaited<ReturnType<typeof readDay>>>(
  { permission: "attendance.read" },
  ({ tx, actor, params }) => readDay(tx, actor, requireDay(params.day)),
  summarizeDay
);
