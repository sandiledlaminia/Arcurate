// Sends a file straight to storage, then asks the server to check it.

import { contentTypeFromName, findFileProblem, type FilePurpose, type UploadTicket } from "@/domain/files/files";
import { api } from "@/lib/api";

const UPLOAD_TIMEOUT_MS = 3 * 60 * 1000; // 5 MB on a slow connection

function describe(file: File) {
  return { name: file.name, contentType: contentTypeFromName(file.name) || file.type, sizeBytes: file.size };
}

export function findProblem(purpose: FilePurpose, file: File): string | null {
  return findFileProblem(purpose, describe(file));
}

// Returns the file's ID. Photos and logos are in use from this moment.
export async function uploadFile(purpose: FilePurpose, file: File, employeeId?: string): Promise<string> {
  const { id, upload } = await api<UploadTicket>("/files", "POST", { purpose, employeeId, ...describe(file) });
  const sent = await fetch(upload.url, {
    method: "PUT",
    headers: upload.headers,
    body: file,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  }).catch(() => null);
  if (!sent) throw new Error("The upload did not finish. Check your connection and try again.");
  // Storage answered, so the connection is fine and trying again will not help.
  if (!sent.ok) throw new Error(`File storage refused the file (code ${sent.status}). Contact support and give them this code.`);
  await api(`/files/${id}/complete`, "POST");
  return id;
}

export async function downloadAttachment(id: string): Promise<void> {
  const { url } = await api<{ url: string }>(`/files/${id}/link`);
  window.location.assign(url); // storage marks it as a download, so the page stays open
}
