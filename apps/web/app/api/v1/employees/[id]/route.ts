import { employeeChangesSchema } from "@/domain/employees/employee";
import { Problem } from "@/domain/errors";
import { can, isOwnRecord, mayAct } from "@/domain/permissions/permissions";
import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { EMPLOYEE_NOT_FOUND, getEmployee, updateEmployee } from "@/server/employees/employees";

type Params = { id: string };

// Managers may read anyone in their company. Employees may only read
// themselves; anyone else looks "not found", so IDs cannot be probed.
export const GET = apiRoute<Params>({ permission: "any" }, ({ tx, actor, params }) => {
  const id = requireId(params.id, EMPLOYEE_NOT_FOUND);
  const isOwnProfile = mayAct(actor, "own.profile.read") && isOwnRecord(actor, id);
  if (!can(actor.role, "employees.read") && !isOwnProfile) {
    throw new Problem("not_found", "not_found", EMPLOYEE_NOT_FOUND);
  }
  return getEmployee(tx, actor, id);
});

// Changes the work email, the status, or both.
export const PATCH = apiRoute<Params, ReturnType<typeof employeeChangesSchema.parse>>(
  { permission: "employees.update", body: employeeChangesSchema },
  ({ tx, actor, params, body }) => updateEmployee(tx, actor, requireId(params.id, EMPLOYEE_NOT_FOUND), body)
);
