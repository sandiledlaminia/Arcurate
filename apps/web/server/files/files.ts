// Uploading happens in three steps:
// 1. startUpload checks permission and gives the browser a link.
// 2. The browser sends the file straight to storage, under "incoming/".
// 3. finishUpload checks the real file, moves it, and puts it to use.
//
// Storage deletes anything left under "incoming/" after a day. A file only
// counts once step 3 is done.

import { and, count, eq, gte, inArray, lt, notExists } from "drizzle-orm";
import { Problem } from "../../domain/errors";
import {
  detectContentType, FILE_RULES, findFileProblem, type FileDetails, type FilePurpose, type NewFile, type UploadTicket,
} from "../../domain/files/files";
import { can, mayAct, type Actor, type Permission } from "../../domain/permissions/permissions";
import { companies, employees, files, leaveRequests } from "../db/schema";
import { enterCompany, inUserTransaction, type Transaction } from "../db/transaction";
import { getStorage } from "./storage";

export const FILE_NOT_FOUND = "File not found.";
const DAY_MS = 24 * 60 * 60 * 1000;

const UPLOAD_PERMISSION: Record<FilePurpose, Permission> = {
  profile_photo: "files.photo.update",
  company_logo: "files.logo.update",
  leave_attachment: "own.leaveAttachment.create",
};

type FileRow = typeof files.$inferSelect;
const incoming = (key: string) => `incoming/${key}`;
const notFound = () => new Problem("not_found", "not_found", FILE_NOT_FOUND);

// Step 1 --------------------------------------------------------------------

export async function startUpload(tx: Transaction, actor: Actor, input: NewFile): Promise<FileRow> {
  const { companyId } = actor;
  if (!mayAct(actor, UPLOAD_PERMISSION[input.purpose])) {
    throw new Problem("forbidden", "not_allowed", "You do not have permission to do this.");
  }

  let employeeId: string | null = null;
  if (input.purpose === "leave_attachment") employeeId = actor.employeeId;
  if (input.purpose === "profile_photo") {
    const [employee] = await tx
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.companyId, companyId), eq(employees.id, input.employeeId)));
    if (!employee) throw new Problem("not_found", "not_found", "Employee not found.");
    employeeId = employee.id;
  }

  const [today] = await tx
    .select({ total: count() })
    .from(files)
    .where(and(
      eq(files.companyId, companyId),
      eq(files.uploadedBy, actor.uid),
      eq(files.purpose, input.purpose),
      gte(files.createdAt, new Date(Date.now() - DAY_MS))
    ));
  if (today.total >= FILE_RULES[input.purpose].dailyLimit) {
    throw new Problem("conflict", "too_many_uploads", "You have uploaded too many files today. Try again tomorrow.");
  }

  const id = crypto.randomUUID();
  const [file] = await tx
    .insert(files)
    .values({
      id, companyId, purpose: input.purpose, employeeId,
      objectKey: `companies/${companyId}/${id}`, // never built from anything the user typed
      originalName: input.name, contentType: input.contentType, sizeBytes: input.sizeBytes,
      uploadedBy: actor.uid,
    })
    .returning();
  return file;
}

export async function toUploadTicket(file: FileRow): Promise<UploadTicket> {
  return {
    id: file.id,
    upload: {
      url: await getStorage().uploadLink(incoming(file.objectKey), file),
      headers: { "Content-Type": file.contentType },
    },
  };
}

// Step 3 --------------------------------------------------------------------

// Only the person who started an upload can finish it.
export async function findOwnUpload(tx: Transaction, actor: Actor, id: string): Promise<FileRow> {
  const [file] = await tx
    .select()
    .from(files)
    .where(and(eq(files.companyId, actor.companyId), eq(files.id, id), eq(files.uploadedBy, actor.uid)));
  if (!file || file.status === "removed") throw notFound();
  return file;
}

// Runs after the first database work has ended, because storage may be slow.
export async function finishUpload(file: FileRow) {
  if (file.status === "ready") return { id: file.id }; // a retry
  const storage = getStorage();
  const from = incoming(file.objectKey);
  const found = await storage.inspect(from);
  if (!found) throw new Problem("conflict", "not_uploaded", "The file did not arrive. Upload it again.");

  const real: FileDetails = {
    name: file.originalName,
    contentType: detectContentType(found.start) ?? "",
    sizeBytes: found.sizeBytes,
  };
  const problem = findFileProblem(file.purpose, real);
  if (problem) throw new Problem("invalid", "invalid_file", problem);

  await storage.copy(from, file.objectKey, found.version);
  const unused = await inUserTransaction(file.uploadedBy, async (tx) => {
    await enterCompany(tx, file.companyId);
    return putToUse(tx, file, real);
  });

  // The upload already worked, so a failed tidy-up must not report an error.
  await Promise.allSettled([from, ...unused].map((key) => storage.remove(key)));
  return { id: file.id };
}

// Marks the file ready and links it. Returns the keys of files it replaces.
async function putToUse(tx: Transaction, file: FileRow, real: FileDetails): Promise<string[]> {
  const { companyId, employeeId } = file;
  const changed = await tx
    .update(files)
    .set({ status: "ready", contentType: real.contentType, sizeBytes: real.sizeBytes })
    .where(and(eq(files.companyId, companyId), eq(files.id, file.id), eq(files.status, "pending")))
    .returning({ id: files.id });
  if (changed.length === 0) return []; // the same request arrived twice

  if (file.purpose === "leave_attachment") return removeUnusedAttachments(tx, companyId, employeeId!);

  let oldId: string | null;
  if (file.purpose === "company_logo") {
    const isCompany = eq(companies.id, companyId);
    [{ oldId }] = await tx.select({ oldId: companies.logoFileId }).from(companies).where(isCompany).for("update");
    await tx.update(companies).set({ logoFileId: file.id }).where(isCompany);
  } else {
    const isEmployee = and(eq(employees.companyId, companyId), eq(employees.id, employeeId!));
    [{ oldId }] = await tx.select({ oldId: employees.photoFileId }).from(employees).where(isEmployee).for("update");
    await tx.update(employees).set({ photoFileId: file.id }).where(isEmployee);
  }
  return oldId ? markRemoved(tx, companyId, [oldId]) : [];
}

// Documents uploaded over a day ago for a leave request that was never sent.
async function removeUnusedAttachments(tx: Transaction, companyId: string, employeeId: string) {
  const unused = await tx
    .select({ id: files.id })
    .from(files)
    .where(and(
      eq(files.companyId, companyId),
      eq(files.employeeId, employeeId),
      eq(files.purpose, "leave_attachment"),
      eq(files.status, "ready"),
      lt(files.createdAt, new Date(Date.now() - DAY_MS)),
      notExists(tx
        .select({ id: leaveRequests.id })
        .from(leaveRequests)
        .where(and(eq(leaveRequests.companyId, companyId), eq(leaveRequests.attachmentFileId, files.id))))
    ));
  return unused.length ? markRemoved(tx, companyId, unused.map((file) => file.id)) : [];
}

async function markRemoved(tx: Transaction, companyId: string, ids: string[]): Promise<string[]> {
  const removed = await tx
    .update(files)
    .set({ status: "removed" })
    .where(and(eq(files.companyId, companyId), inArray(files.id, ids)))
    .returning({ key: files.objectKey });
  return removed.map((file) => file.key);
}

// Leave documents -----------------------------------------------------------

// Checks that a document can go with a new request from this employee.
// Locking it stops one document being used by two requests.
export async function claimAttachment(tx: Transaction, actor: Actor, id: string) {
  const [file] = await tx
    .select({ id: files.id, name: files.originalName, status: files.status, createdAt: files.createdAt })
    .from(files)
    .where(and(
      eq(files.companyId, actor.companyId),
      eq(files.id, id),
      eq(files.purpose, "leave_attachment"),
      eq(files.employeeId, actor.employeeId!),
      eq(files.uploadedBy, actor.uid)
    ))
    .for("update");
  const [used] = await tx
    .select({ id: leaveRequests.id })
    .from(leaveRequests)
    .where(and(eq(leaveRequests.companyId, actor.companyId), eq(leaveRequests.attachmentFileId, id)));
  if (file?.status !== "ready" || used) {
    throw new Problem("conflict", "attachment_unavailable", "The document could not be used. Choose it again.");
  }
  return { id: file.id, name: file.name };
}

// The owner and HR, or the person who sent the request.
export async function findAttachment(tx: Transaction, actor: Actor, id: string) {
  const [file] = await tx
    .select({
      key: files.objectKey, name: files.originalName, contentType: files.contentType,
      requestedBy: leaveRequests.requestedBy,
    })
    .from(files)
    .innerJoin(leaveRequests, and(
      eq(leaveRequests.companyId, files.companyId),
      eq(leaveRequests.attachmentFileId, files.id)
    ))
    .where(and(eq(files.companyId, actor.companyId), eq(files.id, id), eq(files.status, "ready")));
  const isOwn = mayAct(actor, "own.leaveAttachment.read") && file?.requestedBy === actor.uid;
  if (!file || !(isOwn || can(actor.role, "files.leaveAttachment.read"))) throw notFound();
  return file;
}

// Images --------------------------------------------------------------------

export const imageColumns = { key: files.objectKey, contentType: files.contentType };

// Makes a link to a photo or logo. This needs no network, so it is quick.
export async function imageUrl(image: { key: string; contentType: string } | null): Promise<string | null> {
  return image && getStorage().imageLink(image.key, image.contentType);
}
