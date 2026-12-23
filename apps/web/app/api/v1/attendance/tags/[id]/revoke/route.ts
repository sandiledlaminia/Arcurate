import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { revokeTag, TAG_NOT_FOUND } from "@/server/attendance/attendance";

// Stops a tag working. It cannot be switched back on.
export const POST = apiRoute<{ id: string }>({ permission: "attendance.tags.revoke" }, ({ tx, actor, params }) =>
  revokeTag(tx, actor, requireId(params.id, TAG_NOT_FOUND)));
