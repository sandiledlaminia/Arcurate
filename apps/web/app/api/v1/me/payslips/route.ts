import { apiRoute } from "@/server/api/route";
import { listOwnPayslips } from "@/server/payroll/payroll";

// An employee's own payslips, newest first.
export const GET = apiRoute({ permission: "own.payslips.read" }, async ({ tx, actor }) => ({
  payslips: await listOwnPayslips(tx, actor),
}));
