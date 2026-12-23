import { requirePeriod } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { listPayslips } from "@/server/payroll/payroll";

export const GET = apiRoute<{ period: string }>({ permission: "payroll.read" }, async ({ tx, actor, params }) => ({
  payslips: await listPayslips(tx, actor, requirePeriod(params.period)),
}));
