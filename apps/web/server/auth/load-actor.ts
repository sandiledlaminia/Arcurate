// Turns a verified sign-in into a company and role, using only the database.

import { and, eq } from "drizzle-orm";
import { localDay } from "../../domain/attendance/clock";
import { hasLeft } from "../../domain/employees/employment";
import { Problem } from "../../domain/errors";
import type { Actor } from "../../domain/permissions/permissions";
import { companies, employees, memberships } from "../db/schema";
import { enterCompany, type Transaction } from "../db/transaction";
import type { VerifiedUser } from "./verify-token";

export async function loadActor(tx: Transaction, user: VerifiedUser): Promise<Actor> {
  const [membership] = await tx
    .select()
    .from(memberships)
    .where(eq(memberships.firebaseUid, user.uid));
  if (!membership) {
    throw new Problem("forbidden", "not_linked", "No company is linked to this account.");
  }

  if (membership.status !== "active") {
    throw new Problem(
      "forbidden",
      "access_removed",
      "Your access to this company was removed. Ask the company owner if you still need it."
    );
  }

  // From here on, row-level security limits every query to this company.
  await enterCompany(tx, membership.companyId);

  // Also for HR and payroll users who are employees. Someone who has left the
  // company loses both their portal and their role in the team.
  if (membership.employeeId !== null) {
    if (!user.emailVerified) {
      throw new Problem("forbidden", "email_not_verified", "Verify your email before using Arcurate.");
    }
    const [employee] = await tx
      .select({ status: employees.status, leavingDate: employees.leavingDate, timeZone: companies.timeZone })
      .from(employees)
      .innerJoin(companies, eq(companies.id, employees.companyId))
      .where(and(eq(employees.companyId, membership.companyId), eq(employees.id, membership.employeeId)));
    if (!employee || hasLeft(employee, localDay(new Date(), employee.timeZone ?? "UTC"))) {
      throw new Problem("forbidden", "employee_inactive", "This employee profile is not active.");
    }
  }

  return {
    uid: user.uid,
    email: user.email,
    companyId: membership.companyId,
    role: membership.role,
    employeeId: membership.employeeId,
  };
}
