import { notificationSettingsSchema } from "@/domain/companies/settings";
import { apiRoute } from "@/server/api/route";
import { getNotifications, saveNotifications } from "@/server/companies/settings";

// Whether reviewers see leave requests in the app.
export const GET = apiRoute({ permission: "settings.notifications.read" }, ({ tx, actor }) => getNotifications(tx, actor));

export const PUT = apiRoute({ permission: "settings.notifications.update", body: notificationSettingsSchema }, ({ tx, actor, body }) =>
  saveNotifications(tx, actor, body));
