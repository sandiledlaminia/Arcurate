import { newLeaveRequestSchema } from "@/domain/leave/leave";
import { apiRoute } from "@/server/api/route";
import { listOwnLeave, requestLeave } from "@/server/leave/leave";

// An employee's own leave requests.
export const GET = apiRoute({ permission: "own.leave.read" }, async ({ tx, actor }) => ({
  leaveRequests: await listOwnLeave(tx, actor),
}));

export const POST = apiRoute({ permission: "own.leave.create", body: newLeaveRequestSchema }, ({ tx, actor, body }) =>
  requestLeave(tx, actor, body));
