import { invitationSchema } from "@/domain/team/team";
import { apiRoute } from "@/server/api/route";
import { sendEmail } from "@/server/email/email";
import { invite } from "@/server/team/team";

// Invites an HR or payroll user, and emails them the link. If the email fails,
// the invitation still stands and the owner can send the link themselves.
export const POST = apiRoute(
  { permission: "team.manage", body: invitationSchema },
  ({ tx, actor, body }) => invite(tx, actor, body),
  async ({ invitation, email }) => ({ ...invitation, emailed: await sendEmail(email) })
);
