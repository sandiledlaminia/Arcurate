// Tests uploads and downloads for every role, using real PostgreSQL and the
// local storage server. A "token" is "uid|email".

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { GET as getCompany } from "../app/api/v1/company/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { GET as getEmployee } from "../app/api/v1/employees/[id]/route";
import { POST as createEmployee } from "../app/api/v1/employees/route";
import { POST as complete } from "../app/api/v1/files/[id]/complete/route";
import { GET as getLink } from "../app/api/v1/files/[id]/link/route";
import { POST as start } from "../app/api/v1/files/route";
import { GET as listLeave } from "../app/api/v1/leave-requests/route";
import { GET as ownLeave, POST as requestLeave } from "../app/api/v1/me/leave-requests/route";
import { GET as getMe } from "../app/api/v1/me/route";
import { getDatabase } from "../server/db/client";
import { files, memberships } from "../server/db/schema";
import { enterCompany, inUserTransaction, type Transaction } from "../server/db/transaction";
import { getStorage } from "../server/files/storage";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));
verifyToken.mockImplementation(async (token: string) => {
  const [uid, email = ""] = token.split("|");
  return { uid, email, emailVerified: true };
});

afterAll(() => getDatabase().$client.end());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (request: Request, route: any) => Promise<Response>;

async function call(handler: Handler, token: string, body?: unknown, params: Record<string, string> = {}) {
  const response = await handler(
    new Request("http://localhost/api/v1/test", {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve(params) }
  );
  const json = await response.json();
  return { status: response.status, json, code: json?.error?.code as string | undefined };
}

const OWNER = "file-owner|owner@file.example.test";
const PAYROLL = "file-payroll|payroll@file.example.test";
const HR = "file-hr|hr@file.example.test";
const WORKER = "file-worker|worker@file.example.test";
const COLLEAGUE = "file-colleague|colleague@file.example.test";
const STRANGER = "kopano-owner"; // the owner of another company

const PDF = "%PDF-1.7 a made-up doctor's note";
const PNG = "\x89PNG\r\n\x1a\n made-up picture";
const toBytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));

let companyId: string;
let workerId: string;

const inCompany = <T>(work: (tx: Transaction) => Promise<T>) =>
  inUserTransaction("file-owner", async (tx) => {
    await enterCompany(tx, companyId);
    return work(tx);
  });

beforeAll(async () => {
  companyId = (await call(createCompany, OWNER, { name: "File Company" })).json.companyId;
  await call(setUpCompany, OWNER, { color: "blue", corners: "square", countryCode: "SZ" });
  await inCompany((tx) => tx.insert(memberships).values([
    { firebaseUid: "file-payroll", companyId, email: "payroll@file.example.test", role: "payroll" },
    { firebaseUid: "file-hr", companyId, email: "hr@file.example.test", role: "hr" },
  ]));
  const hire = async (fullName: string, token: string) => {
    const { id } = (await call(createEmployee, OWNER, {
      fullName, email: token.split("|")[1], idNumber: "FAKE-1", jobTitle: "Clerk", startDate: "2026-01-05",
      basicSalaryMinor: 500_000,
    })).json;
    await call(activate, token, { employeeId: id });
    return id as string;
  };
  workerId = await hire("Worker", WORKER);
  await hire("Colleague", COLLEAGUE);
});

const describeFile = (purpose: string, content: string, change = {}) => ({
  purpose,
  name: purpose === "leave_attachment" ? "note.pdf" : "picture.png",
  contentType: purpose === "leave_attachment" ? "application/pdf" : "image/png",
  sizeBytes: content.length,
  ...change,
});

const send = (upload: { url: string; headers: Record<string, string> }, content: string) =>
  fetch(upload.url, { method: "PUT", headers: upload.headers, body: toBytes(content) });

async function upload(token: string, purpose: string, content: string, change = {}) {
  const { json } = await call(start, token, describeFile(purpose, content, change));
  expect((await send(json.upload, content)).status).toBe(200);
  const reply = await call(complete, token, {}, { id: json.id });
  return { id: json.id as string, reply };
}

const readStatus = async (id: string) =>
  (await inCompany((tx) => tx.select().from(files).where(eq(files.id, id))))[0];

describe("who may upload", () => {
  it("lets managers add photos, only the owner a logo, and only employees leave documents", async () => {
    const photo = describeFile("profile_photo", PNG, { employeeId: workerId });
    const logo = describeFile("company_logo", PNG);
    const document = describeFile("leave_attachment", PDF);
    const statuses = async (body: unknown) =>
      Promise.all([OWNER, PAYROLL, HR, WORKER].map(async (token) => (await call(start, token, body)).status));
    expect(await statuses(photo)).toEqual([200, 200, 200, 403]);
    expect(await statuses(logo)).toEqual([200, 403, 403, 403]);
    expect(await statuses(document)).toEqual([403, 403, 403, 200]);
  });

  it("refuses a photo for another company's employee", async () => {
    const reply = await call(start, STRANGER, describeFile("profile_photo", PNG, { employeeId: workerId }));
    expect(reply.code).toBe("not_found");
  });

  it("refuses wrong types and sizes before anything is sent", async () => {
    const page = await call(start, WORKER, describeFile("leave_attachment", PDF, { contentType: "text/html" }));
    expect(page.json.error.message).toBe("Choose a PDF, JPEG, or PNG file.");
    const huge = await call(start, WORKER, describeFile("leave_attachment", PDF, { sizeBytes: 6_000_000 }));
    expect(huge.code).toBe("invalid_input");
  });

  it("limits how many files one person can send in a day", async () => {
    const replies = [];
    for (let index = 0; index < 21; index++) {
      replies.push(await call(start, COLLEAGUE, describeFile("leave_attachment", PDF)));
    }
    expect(replies[19].status).toBe(200);
    expect(replies[20].code).toBe("too_many_uploads");
  });
});

describe("checking the real file", () => {
  it("refuses a page pretending to be a PDF, and never keeps it", async () => {
    const { id, reply } = await upload(WORKER, "leave_attachment", "<script>alert(1)</script>");
    expect(reply.code).toBe("invalid_file");
    const file = await readStatus(id);
    expect(file.status).toBe("pending");
    expect(await getStorage().inspect(file.objectKey)).toBeNull();
  });

  it("corrects the type when the name was wrong", async () => {
    const { id } = await upload(WORKER, "leave_attachment", PNG, { name: "scan.pdf" });
    expect((await readStatus(id)).contentType).toBe("image/png");
  });

  it("needs the file to arrive, and only its uploader can finish", async () => {
    const { json } = await call(start, WORKER, describeFile("leave_attachment", PDF));
    expect((await call(complete, WORKER, {}, { id: json.id })).code).toBe("not_uploaded");
    await send(json.upload, PDF);
    for (const token of [HR, COLLEAGUE, STRANGER]) {
      expect((await call(complete, token, {}, { id: json.id })).code).toBe("not_found");
    }
    expect((await call(complete, WORKER, {}, { id: json.id })).status).toBe(200);
    expect((await call(complete, WORKER, {}, { id: json.id })).status).toBe(200); // a retry
  });

  it("cannot be changed after it was checked", async () => {
    const { json } = await call(start, WORKER, describeFile("leave_attachment", PDF));
    await send(json.upload, PDF);
    await call(complete, WORKER, {}, { id: json.id });
    await send(json.upload, "x".repeat(PDF.length)); // the upload link still works for a few minutes
    const kept = await getStorage().inspect((await readStatus(json.id)).objectKey);
    expect(String.fromCharCode(...kept!.start)).toBe(PDF.slice(0, 16));
  });
});

describe("photos and logos", () => {
  it("shows a photo, and removes the one it replaces", async () => {
    const first = await upload(HR, "profile_photo", PNG, { employeeId: workerId });
    const oldKey = (await readStatus(first.id)).objectKey;
    await upload(HR, "profile_photo", `${PNG} two`, { employeeId: workerId });
    expect((await readStatus(first.id)).status).toBe("removed");
    expect(await getStorage().inspect(oldKey)).toBeNull();

    const { photoUrl } = (await call(getEmployee, WORKER, undefined, { id: workerId })).json;
    const image = await fetch(photoUrl);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(toBytes(`${PNG} two`));
  });

  it("shows the logo to everyone in the company and nobody else", async () => {
    await upload(OWNER, "company_logo", PNG);
    expect((await call(getCompany, OWNER)).json.logoUrl).toContain(companyId);
    expect((await call(getMe, WORKER)).json.company.logoUrl).toContain(companyId);
    expect(JSON.stringify((await call(getMe, STRANGER)).json)).not.toContain(companyId);
  });

  it("keeps files private without a signed link", async () => {
    const { logoUrl } = (await call(getCompany, OWNER)).json;
    expect((await fetch(logoUrl.split("?")[0])).status).toBe(403);
  });
});

describe("leave documents", () => {
  const leave = { leaveType: "sick", startDate: "2027-03-10", endDate: "2027-03-10", reason: "Flu" };

  it("go with a request, and open for reviewers and their owner only", async () => {
    const { id } = await upload(WORKER, "leave_attachment", PDF, { name: "doctor's note (é).pdf" });
    expect((await call(getLink, HR, undefined, { id })).code).toBe("not_found"); // not sent yet
    const request = (await call(requestLeave, WORKER, { ...leave, attachmentFileId: id })).json;
    const attachment = { id, name: "doctor's note (é).pdf" };
    expect(request.attachment).toEqual(attachment);
    expect((await call(ownLeave, WORKER)).json.leaveRequests[0].attachment).toEqual(attachment);
    expect((await call(listLeave, HR)).json.leaveRequests[0].attachment).toEqual(attachment);

    for (const token of [OWNER, HR, WORKER]) {
      const { url } = (await call(getLink, token, undefined, { id })).json;
      const download = await fetch(url);
      expect(download.headers.get("content-disposition")).toMatch(/^attachment/);
      expect(await download.text()).toBe(PDF);
    }
    for (const token of [PAYROLL, COLLEAGUE, STRANGER]) {
      expect((await call(getLink, token, undefined, { id })).code).toBe("not_found");
    }
  });

  it("cannot be reused, borrowed or sent before they are checked", async () => {
    const use = async (token: string, id: string) =>
      (await call(requestLeave, token, { ...leave, attachmentFileId: id })).code;
    const { id } = await upload(WORKER, "leave_attachment", PDF);
    expect(await use(COLLEAGUE, id)).toBe("attachment_unavailable");
    expect(await use(WORKER, id)).toBeUndefined();
    expect(await use(WORKER, id)).toBe("attachment_unavailable");
    const { json } = await call(start, WORKER, describeFile("leave_attachment", PDF));
    expect(await use(WORKER, json.id)).toBe("attachment_unavailable");
  });

  it("are tidied up if the request was never sent", async () => {
    const forgotten = await upload(WORKER, "leave_attachment", PDF);
    const { objectKey } = await readStatus(forgotten.id);
    const next = (await call(start, WORKER, describeFile("leave_attachment", PDF))).json;
    await send(next.upload, PDF);
    // Finish the next upload "a day later".
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 25 * 60 * 60 * 1000);
    await call(complete, WORKER, {}, { id: next.id });
    now.mockRestore();
    expect((await readStatus(forgotten.id)).status).toBe("removed");
    expect(await getStorage().inspect(objectKey)).toBeNull();
  });
});
