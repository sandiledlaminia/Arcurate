import { newCompanySchema } from "@/domain/companies/company";
import { newUserRoute } from "@/server/api/route";
import { createCompany } from "@/server/auth/link-account";

// POST /api/v1/companies: sign-up. Creates a company and makes the user its owner.
export const POST = newUserRoute({ body: newCompanySchema }, ({ tx, user, body }) =>
  createCompany(tx, user, body.name));
