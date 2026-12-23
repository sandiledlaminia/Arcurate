import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { LEAVE_NOT_FOUND, markLeaveNotificationRead } from "@/server/leave/leave";

export const PUT = apiRoute<{ id: string }>({ permission: "leaveNotifications.markRead" }, ({ tx, actor, params }) =>
  markLeaveNotificationRead(tx, actor, requireId(params.id, LEAVE_NOT_FOUND)));
