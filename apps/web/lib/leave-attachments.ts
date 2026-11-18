import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";
import { storage } from "@/lib/firebase";

export const MAX_LEAVE_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export type LeaveAttachment = {
  name: string;
  contentType: string;
  sizeBytes: number;
};

export function leaveAttachmentContentType(fileName: string) {
  const extension = fileName.split(".").pop()?.toLowerCase();
  if (extension === "pdf") return "application/pdf";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  return null;
}

export function validateLeaveAttachment(file: File) {
  if (!leaveAttachmentContentType(file.name)) {
    return "Choose a PDF, JPEG, or PNG file.";
  }
  if (file.size < 1 || file.size > MAX_LEAVE_ATTACHMENT_BYTES) {
    return "The attachment must be between 1 byte and 5 MB.";
  }
  if (file.name.length > 255) {
    return "The file name must be 255 characters or fewer.";
  }
  return null;
}

export function leaveAttachmentStoragePath(
  tenantId: string,
  employeeId: string,
  requestId: string
) {
  return `tenants/${tenantId}/employees/${employeeId}/leave-attachments/${requestId}/attachment`;
}

export async function uploadLeaveAttachment(
  file: File,
  tenantId: string,
  employeeId: string,
  requestId: string
): Promise<LeaveAttachment> {
  const contentType = leaveAttachmentContentType(file.name);
  const validationError = validateLeaveAttachment(file);
  if (!contentType || validationError) {
    throw new Error(validationError ?? "Unsupported attachment type.");
  }
  const path = leaveAttachmentStoragePath(tenantId, employeeId, requestId);
  await uploadBytes(ref(storage, path), file, { contentType });
  return { name: file.name, contentType, sizeBytes: file.size };
}

export async function deleteLeaveAttachment(
  tenantId: string,
  employeeId: string,
  requestId: string
) {
  await deleteObject(
    ref(storage, leaveAttachmentStoragePath(tenantId, employeeId, requestId))
  );
}

export async function downloadLeaveAttachment(
  path: string,
  attachment: LeaveAttachment
) {
  const bytes = await getBytes(ref(storage, path), MAX_LEAVE_ATTACHMENT_BYTES);
  const url = URL.createObjectURL(
    new Blob([bytes], { type: attachment.contentType })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.name;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
