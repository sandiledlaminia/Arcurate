// Emails an employee the link to activate their portal.

import { and, eq } from "drizzle-orm";
import { portalActivationEmail } from "../../domain/email/emails";
import { Problem } from "../../domain/errors";
import type { Actor } from "../../domain/permissions/permissions";
import { memberships } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { prepareEmail } from "../email/email";
import { getEmployee } from "./employees";

export async function prepareActivationEmail(tx: Transaction, actor: Actor, id: string) {
  const employee = await getEmployee(tx, actor, id);
  if (employee.status !== "active" || !employee.email) {
    throw new Problem("conflict", "cannot_activate", "Only active employees with a work email can use the portal.");
  }
  const [login] = await tx
    .select({ uid: memberships.firebaseUid })
    .from(memberships)
    .where(and(eq(memberships.companyId, actor.companyId), eq(memberships.employeeId, id)));
  if (login) throw new Problem("conflict", "already_activated", "This employee already has a portal login.");

  const email = await prepareEmail(tx, actor, "portal_activation", employee.email, (company, appUrl) =>
    portalActivationEmail({ company, name: employee.fullName, link: `${appUrl}/activate?employeeId=${id}` }));
  if (!email) {
    throw new Problem(
      "conflict", "too_many_emails", "Too many emails were sent today. Copy the link instead, or try again tomorrow."
    );
  }
  return email;
}
