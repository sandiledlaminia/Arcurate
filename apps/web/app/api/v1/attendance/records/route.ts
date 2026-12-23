import { apiRoute } from "@/server/api/route";
import { listRecords } from "@/server/attendance/attendance";

// The latest 100 clock records, for reviewers.
export const GET = apiRoute({ permission: "attendance.read" }, async ({ tx, actor }) => ({
  records: await listRecords(tx, actor),
}));
