import { eq } from "drizzle-orm";
import type { Me } from "@/domain/companies/me";
import { apiRoute } from "@/server/api/route";
import { getLogoUrl } from "@/server/companies/companies";
import { companies } from "@/server/db/schema";
import { getEmployee } from "@/server/employees/employees";

// GET /api/v1/me: who is signed in, and which company and role they have.
export const GET = apiRoute({ permission: "any" }, async ({ tx, actor }): Promise<Me> => {
  const [company] = await tx
    .select({
      id: companies.id,
      name: companies.name,
      status: companies.status,
      countryCode: companies.countryCode,
      currency: companies.currency,
      timeZone: companies.timeZone,
      language: companies.language,
      isTraining: companies.isTraining,
    })
    .from(companies)
    .where(eq(companies.id, actor.companyId));
  const employee = actor.employeeId ? await getEmployee(tx, actor, actor.employeeId) : null;

  return {
    uid: actor.uid,
    email: actor.email,
    role: actor.role,
    company: { ...company, logoUrl: await getLogoUrl(tx, actor) },
    employee: employee && { id: employee.id, fullName: employee.fullName, jobTitle: employee.jobTitle },
  };
});
