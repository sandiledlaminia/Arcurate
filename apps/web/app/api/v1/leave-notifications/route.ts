import { apiRoute } from "@/server/api/route";
import { listLeaveNotifications } from "@/server/leave/leave";

// The latest leave requests, and which ones this reviewer has read.
export const GET = apiRoute({ permission: "leaveNotifications.read" }, ({ tx, actor }) =>
  listLeaveNotifications(tx, actor));
