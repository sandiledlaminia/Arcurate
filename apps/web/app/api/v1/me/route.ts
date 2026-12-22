import { and, eq } from "drizzle-orm";
import { apiRoute } from "@/server/api/route";
import { companies, employees } from "@/server/db/schema";

// GET /api/v1/me: who is signed in, and which company and role they have.
export const GET = apiRoute({ permission: "any" }, async ({ tx, actor }) => {
  const [company] = await tx
    .select({
      id: companies.id,
      name: companies.name,
      status: companies.status,
      countryCode: companies.countryCode,
      currency: companies.currency,
      timeZone: companies.timeZone,
      language: companies.language,
    })
    .from(companies)
    .where(eq(companies.id, actor.companyId));
  if (!company) throw new Error("The membership points to a missing company.");

  const [employee] = actor.employeeId
    ? await tx
        .select({ id: employees.id, fullName: employees.fullName })
        .from(employees)
        .where(and(eq(employees.companyId, actor.companyId), eq(employees.id, actor.employeeId)))
    : [];

  return { uid: actor.uid, email: actor.email, role: actor.role, company, employee: employee ?? null };
});
