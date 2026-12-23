import { requireId } from "@/server/api/params";
import { apiRoute } from "@/server/api/route";
import { FILE_NOT_FOUND, findOwnUpload, finishUpload } from "@/server/files/files";

// Checks an uploaded file and puts it to use. Only for the uploader.
export const POST = apiRoute<{ id: string }, undefined, Awaited<ReturnType<typeof findOwnUpload>>>(
  { permission: "any" },
  ({ tx, actor, params }) => findOwnUpload(tx, actor, requireId(params.id, FILE_NOT_FOUND)),
  finishUpload
);
