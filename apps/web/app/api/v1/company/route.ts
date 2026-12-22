import { companyProfileSchema } from "@/domain/companies/company";
import { apiRoute } from "@/server/api/route";
import { getCompany, updateCompany } from "@/server/companies/companies";

// The company profile: name and contact details.
export const GET = apiRoute({ permission: "company.read" }, ({ tx, actor }) => getCompany(tx, actor));

export const PATCH = apiRoute({ permission: "company.update", body: companyProfileSchema }, ({ tx, actor, body }) =>
  updateCompany(tx, actor, body));
