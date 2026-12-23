import { z } from "zod";
import { apiRoute } from "@/server/api/route";
import { getPayroll, savePayroll } from "@/server/companies/settings";

// Payroll assumptions. "settings" is null for countries without payroll rules.
export const GET = apiRoute({ permission: "settings.payroll.read" }, ({ tx, actor }) => getPayroll(tx, actor));

// The payroll rules check the contents, so the same checks apply everywhere.
export const PUT = apiRoute(
  { permission: "settings.payroll.update", body: z.strictObject({ asOf: z.iso.date(), settings: z.record(z.string(), z.unknown()) }) },
  ({ tx, actor, body }) => savePayroll(tx, actor, body)
);
