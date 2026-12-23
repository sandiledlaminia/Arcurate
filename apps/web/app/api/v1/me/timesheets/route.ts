import { apiRoute } from "@/server/api/route";
import { listOwnTimesheets } from "@/server/attendance/attendance";

export const GET = apiRoute({ permission: "own.timesheets.read" }, async ({ tx, actor }) => ({
  timesheets: await listOwnTimesheets(tx, actor),
}));
