import { newEmployeeSchema } from "@/domain/employees/employee";
import { apiRoute } from "@/server/api/route";
import { createEmployee, listEmployees } from "@/server/employees/employees";

export const GET = apiRoute({ permission: "employees.read" }, async ({ tx, actor }) => ({
  employees: await listEmployees(tx, actor),
}));

export const POST = apiRoute({ permission: "employees.create", body: newEmployeeSchema }, ({ tx, actor, body }) =>
  createEmployee(tx, actor, body));
