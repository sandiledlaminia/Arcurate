import { newMemberSchema } from "@/domain/team/team";
import { apiRoute } from "@/server/api/route";
import { addEmployee } from "@/server/team/team";

// Gives an employee the HR or payroll role. They keep their own portal.
export const POST = apiRoute({ permission: "team.invite", body: newMemberSchema }, ({ tx, actor, body }) =>
  addEmployee(tx, actor, body));
