import { newPayItemSchema, type NewPayItem } from "@/domain/employees/employee";
import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { addPayItem, EMPLOYEE_NOT_FOUND } from "@/server/employees/employees";

// Adds a monthly allowance or deduction. Returns the updated employee.
export const POST = apiRoute<{ id: string }, NewPayItem>(
  { permission: "employees.update", body: newPayItemSchema },
  ({ tx, actor, params, body }) => addPayItem(tx, actor, requireId(params.id, EMPLOYEE_NOT_FOUND), body)
);
