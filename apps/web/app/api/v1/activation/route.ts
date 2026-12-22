import { z } from "zod";
import { newUserRoute } from "@/server/api/route";
import { activateEmployee } from "@/server/auth/link-account";

const body = z.strictObject({
  employeeId: z.uuid("This activation link is incomplete. Ask your company for a new one."),
});

// POST /api/v1/activation: links a verified user to their employee profile.
export const POST = newUserRoute({ body }, ({ tx, user, body }) => activateEmployee(tx, user, body.employeeId));
