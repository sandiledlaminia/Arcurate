import { markReadSchema } from "@/domain/leave/notifications";
import { apiRoute } from "@/server/api/route";
import { markLeaveNotificationsRead } from "@/server/leave/leave";

// "Mark all as read". The screen sends the ones it is showing, so a request
// that arrives at the same moment stays unread.
export const PUT = apiRoute({ permission: "leaveNotifications.markRead", body: markReadSchema }, ({ tx, actor, body }) =>
  markLeaveNotificationsRead(tx, actor, body.ids));
