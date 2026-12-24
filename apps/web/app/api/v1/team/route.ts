import { apiRoute } from "@/server/api/route";
import { getTeam } from "@/server/team/team";

// The owner, payroll and HR users, and open invitations.
export const GET = apiRoute({ permission: "team.manage" }, ({ tx, actor }) => getTeam(tx, actor));
