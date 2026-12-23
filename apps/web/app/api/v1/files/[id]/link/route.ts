import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { FILE_NOT_FOUND, findAttachment } from "@/server/files/files";
import { getStorage } from "@/server/files/storage";

// A link to download a leave document. It works for one minute.
// findAttachment checks who may have it.
export const GET = apiRoute<{ id: string }, undefined, Awaited<ReturnType<typeof findAttachment>>>(
  { permission: "any" },
  ({ tx, actor, params }) => findAttachment(tx, actor, requireId(params.id, FILE_NOT_FOUND)),
  async (file) => ({ url: await getStorage().downloadLink(file.key, file) })
);
