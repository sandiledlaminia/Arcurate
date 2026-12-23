// Which files people may upload. The browser uses this for quick messages, and
// the server checks again. Limits match storage.rules.

import { z } from "zod";

export type FilePurpose = "profile_photo" | "company_logo" | "leave_attachment";
type ContentType = "application/pdf" | "image/jpeg" | "image/png" | "image/gif" | "image/webp";

const MB = 1024 * 1024;

type Rule = {
  types: readonly ContentType[];
  maxBytes: number;
  dailyLimit: number; // per person, so nobody can fill the storage
  wrongType: string;
  wrongSize: string;
};

export const FILE_RULES: Record<FilePurpose, Rule> = {
  profile_photo: {
    types: ["image/jpeg", "image/png", "image/gif", "image/webp"],
    maxBytes: 5 * MB,
    dailyLimit: 500,
    wrongType: "Choose a JPEG, PNG, GIF, or WebP image.",
    wrongSize: "Profile photos must be 5 MB or smaller.",
  },
  company_logo: {
    types: ["image/jpeg", "image/png", "image/webp"],
    maxBytes: 2 * MB,
    dailyLimit: 50,
    wrongType: "Upload a JPG, PNG, or WebP company logo.",
    wrongSize: "The company logo must be 2 MB or smaller.",
  },
  leave_attachment: {
    types: ["application/pdf", "image/jpeg", "image/png"],
    maxBytes: 5 * MB,
    dailyLimit: 20,
    wrongType: "Choose a PDF, JPEG, or PNG file.",
    wrongSize: "The attachment must be between 1 byte and 5 MB.",
  },
};

export type FileDetails = { name: string; contentType: string; sizeBytes: number };

// Returns what is wrong with a file, or null.
export function findFileProblem(purpose: FilePurpose, file: FileDetails): string | null {
  const rule = FILE_RULES[purpose];
  if (!(rule.types as readonly string[]).includes(file.contentType)) return rule.wrongType;
  if (file.sizeBytes < 1 || file.sizeBytes > rule.maxBytes) return rule.wrongSize;
  if (file.name.length > 255) return "The file name must be 255 characters or fewer.";
  return null;
}

// Browsers do not always know a file's type, so the name decides.
export function contentTypeFromName(name: string): string {
  const types: Record<string, ContentType> = {
    pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    gif: "image/gif", webp: "image/webp",
  };
  return types[name.split(".").pop()?.toLowerCase() ?? ""] ?? "";
}

// Names can lie, so the server looks at how the file really starts.
export function detectContentType(start: Uint8Array): ContentType | null {
  const text = String.fromCharCode(...start.subarray(0, 12));
  if (text.startsWith("%PDF-")) return "application/pdf";
  if (text.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (text.startsWith("GIF87a") || text.startsWith("GIF89a")) return "image/gif";
  if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return "image/webp";
  return null;
}

const details = {
  name: z.string().min(1),
  contentType: z.string(),
  sizeBytes: z.int(),
};

export const newFileSchema = z
  .discriminatedUnion("purpose", [
    z.strictObject({ purpose: z.literal("profile_photo"), employeeId: z.uuid(), ...details }),
    z.strictObject({ purpose: z.literal("company_logo"), ...details }),
    // No employee here: it is always the person who is signed in.
    z.strictObject({ purpose: z.literal("leave_attachment"), ...details }),
  ])
  .superRefine((file, context) => {
    const problem = findFileProblem(file.purpose, file);
    if (problem) context.addIssue({ code: "custom", message: problem, path: ["file"] });
  });
export type NewFile = z.infer<typeof newFileSchema>;

// What the browser needs to send the file straight to storage.
export type UploadTicket = { id: string; upload: { url: string; headers: Record<string, string> } };
