import { requirePeriod } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { previewPayroll } from "@/server/payroll/payroll";

// Calculates a month without saving anything.
export const GET = apiRoute<{ period: string }>({ permission: "payroll.preview" }, ({ tx, actor, params }) =>
  previewPayroll(tx, actor, requirePeriod(params.period)));
