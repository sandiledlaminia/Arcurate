import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { cancelInvitation, INVITATION_NOT_FOUND } from "@/server/team/team";

export const POST = apiRoute<{ id: string }>({ permission: "team.manage" }, ({ tx, actor, params }) =>
  cancelInvitation(tx, actor, requireId(params.id, INVITATION_NOT_FOUND)));
