import { leaveTypeSettingsSchema } from "@/domain/companies/settings";
import { apiRoute } from "@/server/api/route";
import { getLeaveTypes, saveLeaveTypes } from "@/server/companies/settings";

// Which leave types employees may request.
export const GET = apiRoute({ permission: "settings.leaveTypes.read" }, ({ tx, actor }) => getLeaveTypes(tx, actor));

export const PUT = apiRoute({ permission: "settings.leaveTypes.update", body: leaveTypeSettingsSchema }, ({ tx, actor, body }) =>
  saveLeaveTypes(tx, actor, body));
