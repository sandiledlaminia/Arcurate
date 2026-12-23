import { describe, expect, it } from "vitest";
import { contentTypeFromName, detectContentType, findFileProblem, newFileSchema } from "./files";

const pdf = { name: "note.pdf", contentType: "application/pdf", sizeBytes: 100 };
const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));

describe("file rules", () => {
  it("allows each purpose its own types and sizes", () => {
    const MB = 1024 * 1024;
    expect(findFileProblem("leave_attachment", pdf)).toBeNull();
    expect(findFileProblem("profile_photo", pdf)).toMatch(/JPEG, PNG, GIF/);
    expect(findFileProblem("company_logo", { ...pdf, contentType: "image/gif" })).toMatch(/JPG, PNG, or WebP/);
    expect(findFileProblem("leave_attachment", { ...pdf, sizeBytes: 5 * MB })).toBeNull();
    expect(findFileProblem("leave_attachment", { ...pdf, sizeBytes: 5 * MB + 1 })).toMatch(/5 MB/);
    expect(findFileProblem("company_logo", { ...pdf, contentType: "image/png", sizeBytes: 2 * MB + 1 })).toMatch(/2 MB/);
    expect(findFileProblem("leave_attachment", { ...pdf, sizeBytes: 0 })).toMatch(/1 byte/);
    expect(findFileProblem("leave_attachment", { ...pdf, name: "x".repeat(256) })).toMatch(/255/);
  });

  it("never lets an employee name someone else's leave document", () => {
    expect(newFileSchema.safeParse({ purpose: "leave_attachment", ...pdf }).success).toBe(true);
    expect(newFileSchema.safeParse({
      purpose: "leave_attachment", ...pdf, employeeId: "11000000-0000-4000-8000-000000000001",
    }).success).toBe(false);
  });
});

it("reads the type from the name", () => {
  expect(contentTypeFromName("Scan.JPG")).toBe("image/jpeg");
  expect(contentTypeFromName("page.html")).toBe("");
  expect(contentTypeFromName("pdf.")).toBe("");
});

it("recognises files by how they start, not by their name", () => {
  expect(detectContentType(bytes("%PDF-1.7"))).toBe("application/pdf");
  expect(detectContentType(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
  expect(detectContentType(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
  expect(detectContentType(bytes("GIF89a"))).toBe("image/gif");
  expect(detectContentType(bytes("RIFF....WEBP"))).toBe("image/webp");
  expect(detectContentType(bytes("RIFF....WAVE"))).toBeNull();
  expect(detectContentType(bytes("<script>"))).toBeNull();
});
