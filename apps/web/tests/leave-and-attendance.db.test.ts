// Tests leave, the calendar, attendance and timesheets for every role, using
// real PostgreSQL and a new company. A "token" is "uid|email".

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { GET as listRecords } from "../app/api/v1/attendance/records/route";
import { POST as reviewRecord } from "../app/api/v1/attendance/records/[id]/review/route";
import { GET as summary } from "../app/api/v1/attendance/summary/[day]/route";
import { POST as revokeTag } from "../app/api/v1/attendance/tags/[id]/revoke/route";
import { GET as listTags, POST as createTag } from "../app/api/v1/attendance/tags/route";
import { GET as listEvents, POST as createEvent } from "../app/api/v1/calendar-events/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { PATCH as patchEmployee } from "../app/api/v1/employees/[id]/route";
import { POST as createEmployee } from "../app/api/v1/employees/route";
import { GET as holidays } from "../app/api/v1/holidays/route";
import { PUT as markRead } from "../app/api/v1/leave-notifications/[id]/read/route";
import { PUT as markAllRead } from "../app/api/v1/leave-notifications/read/route";
import { GET as listNotifications } from "../app/api/v1/leave-notifications/route";
import { POST as reviewLeave } from "../app/api/v1/leave-requests/[id]/review/route";
import { GET as listLeave } from "../app/api/v1/leave-requests/route";
import { POST as clock } from "../app/api/v1/me/attendance/route";
import { GET as ownLeave, POST as requestLeave } from "../app/api/v1/me/leave-requests/route";
import { PUT as saveHours } from "../app/api/v1/me/timesheets/[day]/route";
import { GET as ownHours } from "../app/api/v1/me/timesheets/route";
import { PUT as saveSchedule } from "../app/api/v1/settings/attendance/route";
import { PUT as saveLeaveTypes } from "../app/api/v1/settings/leave-types/route";
import { PUT as saveNotifications } from "../app/api/v1/settings/notifications/route";
import { getDatabase } from "../server/db/client";
import { memberships } from "../server/db/schema";
import { enterCompany, inUserTransaction } from "../server/db/transaction";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));
verifyToken.mockImplementation(async (token: string) => {
  const [uid, email = ""] = token.split("|");
  return { uid, email, emailVerified: true };
});

// Public holidays come from another website, so tests use a made-up answer.
const holidaySite = vi.fn();
vi.stubGlobal("fetch", holidaySite);
beforeEach(() => {
  vi.setSystemTime(new Date("2027-03-03T06:15:00Z")); // Wednesday, 08:15 in Eswatini
  holidaySite.mockReset().mockImplementation(async () => Response.json([
    { date: "2027-03-04", localName: "Test Day", countryCode: "SZ", global: true },
  ]));
});

afterAll(async () => {
  vi.useRealTimers();
  await getDatabase().$client.end();
});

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

const OWNER = "time-owner|owner@time.example.test";
const PAYROLL = "time-payroll|payroll@time.example.test";
const HR = "time-hr|hr@time.example.test";
const WORKER = "time-worker|worker@time.example.test";
const COLLEAGUE = "time-colleague|colleague@time.example.test";
const STRANGER = "kopano-owner"; // the owner of another company

let companyId: string;
let workerId: string;

beforeAll(async () => {
  companyId = (await call(createCompany, OWNER, { name: "Time Company" })).json.companyId;
  await call(setUpCompany, OWNER, { color: "blue", corners: "square", countryCode: "SZ" });
  await inUserTransaction("time-owner", async (tx) => {
    await enterCompany(tx, companyId);
    await tx.insert(memberships).values([
      { firebaseUid: "time-payroll", companyId, email: "payroll@time.example.test", role: "payroll" },
      { firebaseUid: "time-hr", companyId, email: "hr@time.example.test", role: "hr" },
    ]);
  });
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

const newLeave = { leaveType: "annual", startDate: "2027-03-10", endDate: "2027-03-12", reason: "Rest" };
const askForLeave = async (token = WORKER, change = {}) =>
  (await call(requestLeave, token, { ...newLeave, ...change })).json.id as string;

describe("leave", () => {
  it("lets an employee ask, and shows them only their own requests", async () => {
    const mine = await askForLeave();
    const theirs = await askForLeave(COLLEAGUE);
    const seen = (await call(ownLeave, WORKER)).json.leaveRequests;
    const ids = seen.map((request: { id: string }) => request.id);
    expect(ids).toContain(mine);
    expect(ids).not.toContain(theirs);
    expect(seen[0]).toMatchObject({ ...newLeave, employeeId: workerId, employeeName: "Worker", status: "pending" });
  });

  it("ignores no one's claims: extra fields are refused", async () => {
    expect((await call(requestLeave, WORKER, { ...newLeave, status: "approved" })).code).toBe("invalid_input");
    expect((await call(requestLeave, WORKER, { ...newLeave, employeeId: workerId })).code).toBe("invalid_input");
  });

  it("refuses a leave type the company switched off", async () => {
    await call(saveLeaveTypes, OWNER, { sickEnabled: false, otherEnabled: true });
    expect((await call(requestLeave, WORKER, { ...newLeave, leaveType: "sick" })).code).toBe("leave_type_unavailable");
    await call(saveLeaveTypes, OWNER, { sickEnabled: true, otherEnabled: true });
    expect((await call(requestLeave, WORKER, { ...newLeave, leaveType: "sick" })).status).toBe(200);
  });

  it("is listed and reviewed by the owner and HR only", async () => {
    const id = await askForLeave();
    for (const token of [PAYROLL, WORKER]) {
      expect((await call(listLeave, token)).code).toBe("not_allowed");
      expect((await call(reviewLeave, token, { status: "approved" }, { id })).code).toBe("not_allowed");
    }
    expect((await call(requestLeave, HR, newLeave)).code).toBe("not_allowed");
    expect((await call(listLeave, HR)).json.leaveRequests[0].id).toBe(id);
    expect((await call(reviewLeave, HR, { status: "pending" }, { id })).code).toBe("invalid_input");
    expect((await call(reviewLeave, HR, { status: "approved" }, { id })).json.status).toBe("approved");
  });

  it("can be decided once, even when two reviewers answer together", async () => {
    const id = await askForLeave();
    const replies = await Promise.all([
      call(reviewLeave, OWNER, { status: "approved" }, { id }),
      call(reviewLeave, HR, { status: "declined" }, { id }),
    ]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409]);
  });

  it("is hidden from other companies", async () => {
    const id = await askForLeave();
    expect((await call(reviewLeave, STRANGER, { status: "approved" }, { id })).code).toBe("not_found");
    expect((await call(markRead, STRANGER, {}, { id })).code).toBe("not_found");
    expect(JSON.stringify((await call(listLeave, STRANGER)).json)).not.toContain(id);
    expect((await call(reviewLeave, OWNER, { status: "approved" }, { id: "not-an-id" })).code).toBe("not_found");
  });
});

describe("leave notifications", () => {
  const isRead = async (token: string, id: string) =>
    (await call(listNotifications, token)).json.notifications.find((item: { id: string }) => item.id === id).read;

  it("keeps read marks separate for each reviewer", async () => {
    const id = await askForLeave();
    expect(await isRead(HR, id)).toBe(false);
    await call(markRead, HR, {}, { id });
    expect((await call(markRead, HR, {}, { id })).status).toBe(200); // twice is harmless
    expect(await isRead(HR, id)).toBe(true);
    expect(await isRead(OWNER, id)).toBe(false);
  });

  it("marks several as read at once, for one reviewer only", async () => {
    const ids = [await askForLeave(), await askForLeave()];
    const strangers = crypto.randomUUID(); // not one of this company's requests
    expect((await call(markAllRead, HR, { ids: [...ids, strangers] })).json.ids.sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect(await isRead(HR, id)).toBe(true);
      expect(await isRead(OWNER, id)).toBe(false);
    }
    expect((await call(markAllRead, HR, { ids })).status).toBe(200); // twice is harmless
    expect((await call(markAllRead, STRANGER, { ids })).json).toEqual({ ids: [] });
    expect((await call(markAllRead, PAYROLL, { ids })).code).toBe("not_allowed");
    expect((await call(markAllRead, HR, { ids: [] })).status).toBe(400);
  });

  it("is for the owner and HR, and can be switched off", async () => {
    expect((await call(listNotifications, PAYROLL)).code).toBe("not_allowed");
    expect((await call(listNotifications, WORKER)).code).toBe("not_allowed");
    await call(saveNotifications, OWNER, { inAppLeaveRequests: false });
    expect((await call(listNotifications, HR)).json).toEqual({ enabled: false, notifications: [] });
    await call(saveNotifications, OWNER, { inAppLeaveRequests: true });
  });
});

describe("calendar", () => {
  const event = { title: "Training", category: "training", startDate: "2027-05-01", endDate: "2027-05-02", description: "" };

  it("is written by managers and read by everyone in the company", async () => {
    const created = await call(createEvent, PAYROLL, event);
    expect(created.json).toMatchObject(event);
    for (const token of [OWNER, HR, PAYROLL, WORKER]) {
      expect((await call(listEvents, token)).json.events).toContainEqual(created.json);
    }
    expect((await call(listEvents, STRANGER)).json.events).not.toContainEqual(created.json);
    expect((await call(createEvent, WORKER, event)).code).toBe("not_allowed");
  });

  it("refuses dates in the wrong order", async () => {
    const reply = await call(createEvent, OWNER, { ...event, endDate: "2027-04-30" });
    expect(reply.json.error.message).toBe("Choose a valid date range.");
  });
});

describe("clocking in and out", () => {
  let next = 0;
  const press = (action: string, token = WORKER, requestId = `press-${next++}`) =>
    call(clock, token, { action, requestId });
  const at = (time: string) => vi.setSystemTime(new Date(time));

  it("records one check-in and one check-out a day, in order", async () => {
    at("2027-03-01T06:00:00Z");
    expect((await press("check-out")).json.error.message).toBe("Check in before checking out.");
    expect((await press("check-in", WORKER, "same")).json).toEqual({ action: "check-in", day: "2027-03-01" });
    expect((await press("check-in", WORKER, "same")).json).toEqual({ action: "check-in", day: "2027-03-01" }); // a retry
    expect((await press("check-out", WORKER, "same")).code).toBe("request_id_used");
    expect((await press("check-in")).json.error.message).toBe("You have already checked in today.");
    expect((await press("check-out")).json.action).toBe("check-out");
    expect((await press("check-out")).json.error.message).toBe("You have already checked out today.");
  });

  it("uses the day in the company's time zone", async () => {
    at("2027-03-01T22:30:00Z"); // already 2 March in Eswatini
    expect((await press("check-in")).json.day).toBe("2027-03-02");
  });

  it("still works after HR changes the work email", async () => {
    at("2027-03-26T06:00:00Z");
    const rename = (email: string) => call(patchEmployee, HR, { email }, { id: workerId });
    expect((await rename("new-address@time.example.test")).status).toBe(200);
    expect((await press("check-in")).json).toEqual({ action: "check-in", day: "2027-03-26" });
    await rename(WORKER.split("|")[1]);
  });

  it("counts taps at the same moment once", async () => {
    at("2027-03-05T06:00:00Z");
    const replies = await Promise.all([press("check-in"), press("check-in"), press("check-in")]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409, 409]);
  });

  it("works out what a door tag means", async () => {
    const tagId = (await call(createTag, HR, { name: "Gate" })).json.id;
    const tap = (requestId: string, change = {}, token = WORKER) =>
      call(clock, token, { tagId, companyId, requestId, ...change });
    at("2027-03-08T06:00:00Z");
    expect((await tap("tap-1")).json.action).toBe("check-in");
    at("2027-03-08T06:00:30Z");
    expect((await tap("tap-2")).json.action).toBe("duplicate");
    at("2027-03-08T15:00:00Z");
    expect((await tap("tap-3")).json.action).toBe("check-out");
    expect((await tap("tap-4")).json.action).toBe("complete");

    const otherCompany = "00000000-0000-4000-8000-000000000000";
    expect((await tap("tap-5", { companyId: otherCompany })).code).toBe("tag_not_allowed");
    expect((await tap("tap-6", { tagId: otherCompany })).code).toBe("tag_not_allowed");
    expect((await call(revokeTag, HR, {}, { id: tagId })).json.active).toBe(false);
    expect((await tap("tap-7")).code).toBe("tag_not_allowed");
  });

  it("keeps door tags to the owner and HR", async () => {
    for (const token of [PAYROLL, WORKER]) {
      expect((await call(listTags, token)).code).toBe("not_allowed");
      expect((await call(createTag, token, { name: "Gate" })).code).toBe("not_allowed");
    }
    expect((await call(clock, HR, { action: "check-in", requestId: "hr" })).code).toBe("not_allowed");
    const tagId = (await call(createTag, OWNER, { name: "Back door" })).json.id;
    expect((await call(revokeTag, STRANGER, {}, { id: tagId })).code).toBe("not_found");
  });

  it("is reviewed once, and again after a check-out", async () => {
    at("2027-03-09T06:00:00Z");
    await press("check-in");
    const find = async () => (await call(listRecords, HR)).json.records.find(
      (record: { day: string; employeeName: string }) => record.day === "2027-03-09" && record.employeeName === "Worker");
    const { id } = await find();
    expect((await call(reviewRecord, PAYROLL, { status: "approved" }, { id })).code).toBe("not_allowed");
    expect((await call(reviewRecord, STRANGER, { status: "approved" }, { id })).code).toBe("not_found");
    expect((await call(reviewRecord, HR, { status: "approved" }, { id })).json.reviewStatus).toBe("approved");
    expect((await call(reviewRecord, OWNER, { status: "rejected" }, { id })).code).toBe("already_reviewed");
    at("2027-03-09T15:00:00Z");
    await press("check-out");
    expect((await find()).reviewStatus).toBe("pending");
  });
});

describe("timesheets", () => {
  it("lets an employee save and correct their own hours", async () => {
    await call(saveHours, WORKER, { hours: 7.25 }, { day: "2027-02-01" });
    await call(saveHours, WORKER, { hours: 8 }, { day: "2027-02-01" });
    await call(saveHours, COLLEAGUE, { hours: 3 }, { day: "2027-02-01" });
    expect((await call(ownHours, WORKER)).json.timesheets).toEqual([{ day: "2027-02-01", hours: 8 }]);
  });

  it("refuses impossible hours, days and roles", async () => {
    for (const hours of [-1, 24.5, 7.123, "8"]) {
      expect((await call(saveHours, WORKER, { hours }, { day: "2027-02-01" })).code).toBe("invalid_input");
    }
    expect((await call(saveHours, WORKER, { hours: 8 }, { day: "2027-02-30" })).code).toBe("invalid_day");
    expect((await call(saveHours, OWNER, { hours: 8 }, { day: "2027-02-01" })).code).toBe("not_allowed");
  });
});

describe("attendance summary", () => {
  const look = (day: string, token = HR) => call(summary, token, undefined, { day });

  it("asks for a schedule first", async () => {
    expect((await look("2027-03-03")).json).toEqual({ missing: "schedule", holidaysUnknown: false, rows: [] });
    await call(saveSchedule, OWNER, { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8 });
  });

  it("brings clock times, hours, leave and holidays together", async () => {
    await call(clock, COLLEAGUE, { action: "check-in", requestId: "late" }); // 08:15
    await call(saveHours, COLLEAGUE, { hours: 7.5 }, { day: "2027-03-03" });
    const id = await askForLeave(WORKER, { startDate: "2027-03-03", endDate: "2027-03-03" });
    await call(reviewLeave, HR, { status: "approved" }, { id });

    const [colleague, worker] = (await look("2027-03-03")).json.rows;
    expect(colleague).toMatchObject({ fullName: "Colleague", statuses: ["present", "late"], hoursReported: 7.5, checkOutAt: null });
    expect(worker).toMatchObject({ fullName: "Worker", statuses: ["on leave"], checkInAt: null });

    vi.setSystemTime(new Date("2027-03-20T08:00:00Z"));
    expect((await look("2027-03-04")).json.rows[0].statuses).toEqual(["off"]); // the public holiday
    expect((await look("2027-03-16")).json.rows[0].statuses).toEqual(["absent"]);
  });

  it("still shows the day, without guessing, when holidays cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    holidaySite.mockRejectedValue(new Error("offline"));
    const { json } = await look("2027-03-03");
    expect(json.holidaysUnknown).toBe(true);
    expect(json.rows[0]).toMatchObject({ fullName: "Colleague", statuses: ["present"], hoursReported: 7.5 });
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await look("2027-03-16")).json.rows[0].statuses).toEqual([]); // not "absent"
  });

  it("is for the owner and HR only", async () => {
    expect((await look("2027-03-03", PAYROLL)).code).toBe("not_allowed");
    expect((await look("2027-03-03", WORKER)).code).toBe("not_allowed");
    expect((await look("tomorrow")).code).toBe("invalid_day");
    expect(JSON.stringify((await look("2027-03-03", STRANGER)).json)).not.toContain(workerId);
  });
});

it("serves public holidays without signing in", async () => {
  const reply = await holidays(new Request("http://localhost/api/v1/holidays?country=SZ&year=2027"));
  expect(await reply.json()).toEqual({ holidays: [{ date: "2027-03-04", name: "Test Day" }] });
  const refused = await holidays(new Request("http://localhost/api/v1/holidays?country=GB&year=2027"));
  expect(refused.status).toBe(400);
});
