import type { z } from "zod";
import { teamRoleSchema } from "@/domain/team/team";
import { apiRoute } from "@/server/api/route";
import { changeRole } from "@/server/team/team";

// Switches a team member between HR and payroll.
export const PATCH = apiRoute<{ uid: string }, z.infer<typeof teamRoleSchema>>(
  { permission: "team.manage", body: teamRoleSchema },
  ({ tx, actor, params, body }) => changeRole(tx, actor, params.uid, body.role)
);
