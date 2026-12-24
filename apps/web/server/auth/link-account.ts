// Linking a new sign-in to a company, by creating one or by activating an
// employee profile. Both start with a user who has no company yet.

import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Problem } from "../../domain/errors";
import { brokeUniqueRule } from "../db/errors";
import { companies, employees, memberships } from "../db/schema";
import { enterCompany, type Transaction } from "../db/transaction";
import type { VerifiedUser } from "./verify-token";

// Makes a double click wait for the first one to finish, then returns any
// link that already exists.
export async function findExistingLink(tx: Transaction, uid: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${uid}, 0))`);
  const [membership] = await tx.select().from(memberships).where(eq(memberships.firebaseUid, uid));
  return membership;
}

export const alreadyLinked = () =>
  new Problem("conflict", "already_linked", "This account is already linked to a company or employee profile.");

export async function createCompany(tx: Transaction, user: VerifiedUser, name: string) {
  const existing = await findExistingLink(tx, user.uid);
  if (existing) {
    if (existing.role !== "owner") throw alreadyLinked();
    return { companyId: existing.companyId };
  }

  const companyId = randomUUID();
  await enterCompany(tx, companyId);
  await tx.insert(companies).values({ id: companyId, name, ownerUid: user.uid });
  await tx.insert(memberships).values({
    firebaseUid: user.uid, companyId, email: user.email, role: "owner",
  });
  return { companyId };
}

export async function activateEmployee(tx: Transaction, user: VerifiedUser, employeeId: string) {
  if (!user.emailVerified || !user.email) {
    throw new Problem("forbidden", "email_not_verified", "Verify your email first, then select this button again.");
  }
  const existing = await findExistingLink(tx, user.uid);
  if (existing) {
    if (existing.employeeId !== employeeId) throw alreadyLinked();
    return { companyId: existing.companyId, employeeId };
  }

  // Row-level security now shows only active employees with this exact
  // verified email. The company comes from that row, not from the link.
  await tx.execute(sql`select set_config('app.activation_email', ${user.email}, true)`);
  const [employee] = await tx
    .select({ companyId: employees.companyId })
    .from(employees)
    .where(eq(employees.id, employeeId));
  if (!employee) {
    throw new Problem(
      "forbidden",
      "activation_refused",
      "This link does not match an active employee profile with your email. Ask your company to check your work email and send a new link."
    );
  }

  await enterCompany(tx, employee.companyId);
  try {
    await tx.insert(memberships).values({
      firebaseUid: user.uid, companyId: employee.companyId, email: user.email, role: "employee", employeeId,
    });
  } catch (error) {
    // Otherwise, changing the work email would let a second person in to read
    // this employee's payslips.
    if (brokeUniqueRule(error, "memberships_employee_key")) {
      throw new Problem(
        "conflict",
        "already_activated",
        "This employee already has a portal login. Log in with the email you first activated with."
      );
    }
    throw error;
  }
  return { companyId: employee.companyId, employeeId };
}
