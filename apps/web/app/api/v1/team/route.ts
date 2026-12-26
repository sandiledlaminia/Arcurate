import { apiRoute } from "@/server/api/route";
import { getTeam } from "@/server/team/team";

// The owner, payroll and HR users, employees who could join them, and open invitations.
export const GET = apiRoute({ permission: "team.read" }, ({ tx, actor }) => getTeam(tx, actor));
