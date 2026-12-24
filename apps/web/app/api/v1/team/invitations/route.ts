import { invitationSchema } from "@/domain/team/team";
import { apiRoute } from "@/server/api/route";
import { invite } from "@/server/team/team";

// Invites an HR or payroll user. The owner sends them the link.
export const POST = apiRoute({ permission: "team.manage", body: invitationSchema }, ({ tx, actor, body }) =>
  invite(tx, actor, body));
