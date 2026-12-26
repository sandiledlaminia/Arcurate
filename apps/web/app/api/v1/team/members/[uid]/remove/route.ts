import { apiRoute } from "@/server/api/route";
import { removeMember } from "@/server/team/team";

// Ends a team member's access. An employee keeps their own portal.
export const POST = apiRoute<{ uid: string }>({ permission: "team.manage" }, ({ tx, actor, params }) =>
  removeMember(tx, actor, params.uid));
