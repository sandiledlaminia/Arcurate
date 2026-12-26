// People who help run a company: the owner, payroll and HR. Some of them are
// also employees of the company, and keep their own portal.

import { z } from "zod";
import { workEmailSchema } from "../employees/employee";
import type { Role } from "../permissions/permissions";

// The owner cannot be invited, changed or removed.
export const TEAM_ROLES = ["hr", "payroll"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

// Which roles someone may give to others. HR may add HR, but only the owner
// may give access to payroll.
export function rolesToGive(role: Role): readonly TeamRole[] {
  if (role === "owner") return TEAM_ROLES;
  return role === "hr" ? ["hr"] : [];
}

export const INVITATION_DAYS = 14;

export const invitationSchema = z.strictObject({ email: workEmailSchema, role: z.enum(TEAM_ROLES) });
export type NewInvitation = z.infer<typeof invitationSchema>;

// Gives a role to an employee who already has a portal login.
export const newMemberSchema = z.strictObject({
  employeeId: z.uuid("Choose an employee."),
  role: z.enum(TEAM_ROLES),
});
export type NewMember = z.infer<typeof newMemberSchema>;

export const teamRoleSchema = z.strictObject({ role: z.enum(TEAM_ROLES) });

export const joinSchema = z.strictObject({
  invitationId: z.uuid("This invitation link is incomplete. Ask your company for a new one."),
});

// As the API returns them. expiresAt is ISO text.
export type TeamMember = {
  uid: string;
  email: string;
  role: "owner" | TeamRole;
  // Only for team members who are also employees. hasLeft means they no longer
  // work here, so they cannot log in even though they still have the role.
  employee: { id: string; fullName: string; hasLeft: boolean } | null;
};
// An employee with a portal login who could be given a role.
export type TeamCandidate = { employeeId: string; fullName: string; email: string };
export type TeamInvitation = { id: string; email: string; role: TeamRole; expiresAt: string };
export type Team = { members: TeamMember[]; candidates: TeamCandidate[]; invitations: TeamInvitation[] };
