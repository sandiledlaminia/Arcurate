import { newFileSchema } from "@/domain/files/files";
import { apiRoute } from "@/server/api/route";
import { startUpload, toUploadTicket } from "@/server/files/files";

// Asks for a link to upload a file. Who may do it depends on the file's
// purpose, so startUpload checks the permission.
export const POST = apiRoute(
  { permission: "any", body: newFileSchema },
  ({ tx, actor, body }) => startUpload(tx, actor, body),
  toUploadTicket
);
