import { newTagSchema } from "@/domain/attendance/clock";
import { apiRoute } from "@/server/api/route";
import { createTag, listTags } from "@/server/attendance/attendance";

// Door tags that employees tap to clock in and out.
export const GET = apiRoute({ permission: "attendance.tags.read" }, async ({ tx, actor }) => ({
  tags: await listTags(tx, actor),
}));

export const POST = apiRoute({ permission: "attendance.tags.create", body: newTagSchema }, ({ tx, actor, body }) =>
  createTag(tx, actor, body.name));
