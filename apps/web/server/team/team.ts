// The owner manages who else may help run the company.

import { and, asc, eq, gt, ne, sql } from "drizzle-orm";
import { teamInvitationEmail } from "../../domain/email/emails";
import { Problem } from "../../domain/errors";
import type { Actor } from "../../domain/permissions/permissions";
import {
  INVITATION_DAYS, type NewInvitation, type Team, type TeamInvitation, type TeamMember, type TeamRole,
} from "../../domain/team/team";
import { alreadyLinked, findExistingLink } from "../auth/link-account";
import type { VerifiedUser } from "../auth/verify-token";
import { prepareEmail, type Email } from "../email/email";
import { brokeUniqueRule } from "../db/errors";
import { memberships, teamInvitations } from "../db/schema";
import { enterCompany, type Transaction } from "../db/transaction";

export const INVITATION_NOT_FOUND = "Invitation not found. It may have been used or cancelled.";

export async function getTeam(tx: Transaction, actor: Actor): Promise<Team> {
  const members = await tx
    .select({ uid: memberships.firebaseUid, email: memberships.email, role: memberships.role })
    .from(memberships)
    .where(and(
      eq(memberships.companyId, actor.companyId),
      eq(memberships.status, "active"),
      ne(memberships.role, "employee")
    ))
    .orderBy(asc(memberships.createdAt), asc(memberships.firebaseUid));
  const invitations = await tx
    .select({
      id: teamInvitations.id, email: teamInvitations.email, role: teamInvitations.role,
      expiresAt: teamInvitations.expiresAt,
    })
    .from(teamInvitations)
    .where(and(
      eq(teamInvitations.companyId, actor.companyId),
      eq(teamInvitations.status, "pending"),
      gt(teamInvitations.expiresAt, new Date())
    ))
    .orderBy(asc(teamInvitations.createdAt), asc(teamInvitations.id));
  return {
    members: members as TeamMember[],
    invitations: invitations.map((row) => ({ ...row, expiresAt: row.expiresAt.toISOString() })),
  };
}

export async function invite(
  tx: Transaction, actor: Actor, input: NewInvitation
): Promise<{ invitation: TeamInvitation; email: Email | null }> {
  const { companyId } = actor;
  const [existing] = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(
      eq(memberships.companyId, companyId),
      eq(memberships.status, "active"),
      eq(sql`lower(${memberships.email})`, input.email)
    ));
  if (existing) {
    throw new Problem("conflict", "already_member", existing.role === "employee"
      ? "This person already uses this email for the employee portal. Each login has one role, so invite them with a different email."
      : "This person is already on your team.");
  }

  // Inviting someone again replaces their earlier invitation.
  await tx
    .update(teamInvitations)
    .set({ status: "cancelled" })
    .where(and(
      eq(teamInvitations.companyId, companyId),
      eq(teamInvitations.status, "pending"),
      eq(sql`lower(${teamInvitations.email})`, input.email)
    ));
  try {
    const [created] = await tx
      .insert(teamInvitations)
      .values({
        companyId, ...input, invitedBy: actor.uid,
        expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 60 * 60 * 1000),
      })
      .returning();
    const email = await prepareEmail(tx, actor, "team_invitation", created.email, (company, appUrl) =>
      teamInvitationEmail({
        company, role: created.role, days: INVITATION_DAYS, link: `${appUrl}/join?invitationId=${created.id}`,
      }));
    return {
      invitation: {
        id: created.id, email: created.email, role: created.role, expiresAt: created.expiresAt.toISOString(),
      },
      email,
    };
  } catch (error) {
    if (brokeUniqueRule(error, "team_invitations_pending_key")) {
      throw new Problem("conflict", "already_invited", "This person was invited a moment ago.");
    }
    throw error;
  }
}

export async function cancelInvitation(tx: Transaction, actor: Actor, id: string) {
  const changed = await tx
    .update(teamInvitations)
    .set({ status: "cancelled" })
    .where(and(
      eq(teamInvitations.companyId, actor.companyId),
      eq(teamInvitations.id, id),
      eq(teamInvitations.status, "pending")
    ))
    .returning({ id: teamInvitations.id });
  if (changed.length === 0) throw new Problem("not_found", "not_found", INVITATION_NOT_FOUND);
  return { id };
}

async function changeMember(
  tx: Transaction, actor: Actor, uid: string, change: { role: TeamRole } | { status: "removed" }
) {
  const isMember = and(
    eq(memberships.companyId, actor.companyId),
    eq(memberships.firebaseUid, uid),
    eq(memberships.status, "active")
  );
  const [member] = await tx.select({ role: memberships.role }).from(memberships).where(isMember);
  if (!member || member.role === "employee") throw new Problem("not_found", "not_found", "Team member not found.");
  if (member.role === "owner") {
    throw new Problem("conflict", "owner_protected", "The company owner cannot be changed or removed.");
  }
  await tx.update(memberships).set({ ...change, changedBy: actor.uid, changedAt: new Date() }).where(isMember);
  return { uid };
}

export function changeRole(tx: Transaction, actor: Actor, uid: string, role: TeamRole) {
  return changeMember(tx, actor, uid, { role });
}

// Works from their next request. Their past work stays on record.
export function removeMember(tx: Transaction, actor: Actor, uid: string) {
  return changeMember(tx, actor, uid, { status: "removed" });
}

async function wasAcceptedBy(tx: Transaction, companyId: string, uid: string, invitationId: string) {
  await enterCompany(tx, companyId);
  const [accepted] = await tx
    .select({ id: teamInvitations.id })
    .from(teamInvitations)
    .where(and(
      eq(teamInvitations.companyId, companyId),
      eq(teamInvitations.id, invitationId),
      eq(teamInvitations.acceptedBy, uid)
    ));
  return accepted !== undefined;
}

export async function join(tx: Transaction, user: VerifiedUser, invitationId: string) {
  if (!user.emailVerified || !user.email) {
    throw new Problem("forbidden", "email_not_verified", "Verify your email first, then select this button again.");
  }
  const existing = await findExistingLink(tx, user.uid);

  // Row-level security now shows only open invitations for this verified
  // email. The company and role come from that row, not from the link.
  await tx.execute(sql`select set_config('app.invitation_email', ${user.email}, true)`);
  const [found] = await tx
    .select({ companyId: teamInvitations.companyId })
    .from(teamInvitations)
    .where(eq(teamInvitations.id, invitationId));
  if (!found) {
    if (existing?.status === "active" && await wasAcceptedBy(tx, existing.companyId, user.uid, invitationId)) {
      return { companyId: existing.companyId }; // a retry after it already worked
    }
    throw new Problem(
      "forbidden",
      "invitation_refused",
      "This link does not match an open invitation for your email. It may have expired. Ask your company for a new one."
    );
  }
  // One login belongs to one company. A removed person may return to the same one.
  if (existing && (existing.status === "active" || existing.companyId !== found.companyId || existing.role === "employee")) {
    throw alreadyLinked();
  }

  const { companyId } = found;
  await enterCompany(tx, companyId);
  const now = new Date();
  // Claims the invitation, unless the owner cancelled it a moment ago.
  const [claimed] = await tx
    .update(teamInvitations)
    .set({ status: "accepted", acceptedBy: user.uid, acceptedAt: now })
    .where(and(
      eq(teamInvitations.companyId, companyId),
      eq(teamInvitations.id, invitationId),
      eq(teamInvitations.status, "pending")
    ))
    .returning({ role: teamInvitations.role, invitedBy: teamInvitations.invitedBy });
  if (!claimed) throw new Problem("not_found", "not_found", INVITATION_NOT_FOUND);

  if (existing) {
    await tx
      .update(memberships)
      .set({ role: claimed.role, status: "active", changedBy: claimed.invitedBy, changedAt: now })
      .where(and(eq(memberships.companyId, companyId), eq(memberships.firebaseUid, user.uid)));
  } else {
    await tx.insert(memberships).values({ firebaseUid: user.uid, companyId, email: user.email, role: claimed.role });
  }
  return { companyId };
}
