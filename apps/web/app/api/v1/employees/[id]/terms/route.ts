import { newTermsSchema, type NewTerms } from "@/domain/employees/terms";
import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { addTerms, EMPLOYEE_NOT_FOUND, listTerms } from "@/server/employees/employees";

type Params = { id: string };

// Job and salary history, newest first.
export const GET = apiRoute<Params>({ permission: "employees.read" }, async ({ tx, actor, params }) => ({
  terms: await listTerms(tx, actor, requireId(params.id, EMPLOYEE_NOT_FOUND)),
}));

// Adds a new job title or salary from a date. Nothing is overwritten.
export const POST = apiRoute<Params, NewTerms>(
  { permission: "employees.update", body: newTermsSchema },
  ({ tx, actor, params, body }) => addTerms(tx, actor, requireId(params.id, EMPLOYEE_NOT_FOUND), body)
);
