import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { EMPLOYEE_NOT_FOUND, endPayItem } from "@/server/employees/employees";

// Stops a pay item. Its history is kept. Returns the updated employee.
export const DELETE = apiRoute<{ id: string; itemId: string }>(
  { permission: "employees.update" },
  ({ tx, actor, params }) =>
    endPayItem(
      tx,
      actor,
      requireId(params.id, EMPLOYEE_NOT_FOUND),
      requireId(params.itemId, "Pay item not found.")
    )
);
