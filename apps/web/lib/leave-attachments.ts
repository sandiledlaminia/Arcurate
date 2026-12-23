// Checks a leave document before it is sent. Uploading and downloading return
// in phase 5, with the new file storage.

export const MAX_LEAVE_ATTACHMENT_BYTES = 5 * 1024 * 1024;

function hasAllowedType(fileName: string) {
  return /\.(pdf|jpe?g|png)$/i.test(fileName);
}

export function validateLeaveAttachment(file: File) {
  if (!hasAllowedType(file.name)) {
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
