// People who help run a company: the owner, payroll and HR. Employees are
// separate. They get access from their employee record.

import { z } from "zod";
import { workEmailSchema } from "../employees/employee";

// The owner cannot be invited, changed or removed.
export const TEAM_ROLES = ["hr", "payroll"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const INVITATION_DAYS = 14;

export const invitationSchema = z.strictObject({ email: workEmailSchema, role: z.enum(TEAM_ROLES) });
export type NewInvitation = z.infer<typeof invitationSchema>;

export const teamRoleSchema = z.strictObject({ role: z.enum(TEAM_ROLES) });

export const joinSchema = z.strictObject({
  invitationId: z.uuid("This invitation link is incomplete. Ask your company for a new one."),
});

// As the API returns them. expiresAt is ISO text.
export type TeamMember = { uid: string; email: string; role: "owner" | TeamRole };
export type TeamInvitation = { id: string; email: string; role: TeamRole; expiresAt: string };
export type Team = { members: TeamMember[]; invitations: TeamInvitation[] };
