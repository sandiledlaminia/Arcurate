import { companySetupSchema } from "@/domain/companies/company";
import { apiRoute } from "@/server/api/route";
import { setUpCompany } from "@/server/companies/companies";

// POST /api/v1/company/setup: the one-time step after sign-up.
export const POST = apiRoute({ permission: "company.setup", body: companySetupSchema }, ({ tx, actor, body }) =>
  setUpCompany(tx, actor, body));
