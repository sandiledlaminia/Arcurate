import { apiRoute } from "@/server/api/route";
import { listLeave } from "@/server/leave/leave";

// Every request in the company, newest first, for reviewers.
export const GET = apiRoute({ permission: "leave.read" }, async ({ tx, actor }) => ({
  leaveRequests: await listLeave(tx, actor),
}));
