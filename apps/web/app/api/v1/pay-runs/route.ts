import { z } from "zod";
import { periodSchema } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { finalisePayroll } from "@/server/payroll/payroll";

const body = z.strictObject({
  period: periodSchema,
  fingerprint: z.string().max(100), // from the preview
  confirmed: z.literal(true, "Confirm that you have checked deductions, allowances and working days."),
});

// Finalises a month for good. Safe to repeat.
export const POST = apiRoute({ permission: "payroll.finalise", body }, ({ tx, actor, body }) =>
  finalisePayroll(tx, actor, body));
