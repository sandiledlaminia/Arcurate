import { joinSchema } from "@/domain/team/team";
import { newUserRoute } from "@/server/api/route";
import { join } from "@/server/team/team";

// Accepts an invitation. The server finds the company from the verified email.
export const POST = newUserRoute({ body: joinSchema }, ({ tx, user, body }) => join(tx, user, body.invitationId));
