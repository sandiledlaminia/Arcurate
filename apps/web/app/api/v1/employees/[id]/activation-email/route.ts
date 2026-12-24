import { Problem } from "@/domain/errors";
import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { sendEmail } from "@/server/email/email";
import { prepareActivationEmail } from "@/server/employees/activation-email";
import { EMPLOYEE_NOT_FOUND } from "@/server/employees/employees";

export const POST = apiRoute<{ id: string }, undefined, Awaited<ReturnType<typeof prepareActivationEmail>>>(
  { permission: "employees.update" },
  ({ tx, actor, params }) => prepareActivationEmail(tx, actor, requireId(params.id, EMPLOYEE_NOT_FOUND)),
  async (email) => {
    if (await sendEmail(email)) return { sentTo: email.to };
    throw new Problem("unavailable", "email_unavailable", "The email could not be sent. Copy the link instead.");
  }
);
