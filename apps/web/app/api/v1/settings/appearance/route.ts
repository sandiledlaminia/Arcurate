import { appearanceSchema } from "@/domain/companies/settings";
import { apiRoute } from "@/server/api/route";
import { getAppearance, saveAppearance } from "@/server/companies/settings";

// The company's color and corner style.
export const GET = apiRoute({ permission: "settings.appearance.read" }, ({ tx, actor }) => getAppearance(tx, actor));

export const PUT = apiRoute({ permission: "settings.appearance.update", body: appearanceSchema }, ({ tx, actor, body }) =>
  saveAppearance(tx, actor, body));
