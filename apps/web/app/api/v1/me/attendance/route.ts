import { clockSchema } from "@/domain/attendance/clock";
import { apiRoute } from "@/server/api/route";
import { clock } from "@/server/attendance/attendance";

// Clocks an employee in or out, from a button or a door tag.
export const POST = apiRoute({ permission: "own.attendance.create", body: clockSchema }, ({ tx, actor, body }) =>
  clock(tx, actor, body));
