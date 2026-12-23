import { requireId, requirePeriod } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { getPayslip } from "@/server/payroll/payroll";

export const GET = apiRoute<{ period: string; employeeId: string }>(
  { permission: "payroll.read" },
  ({ tx, actor, params }) =>
    getPayslip(tx, actor, requirePeriod(params.period), requireId(params.employeeId, "Payslip not found."))
);
