// Tests raises, leaving dates and activation emails, using real PostgreSQL and
// a new company. A "token" is "uid|email". The date is fixed at 10 November 2026.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { GET as summary } from "../app/api/v1/attendance/summary/[day]/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { POST as emailActivation } from "../app/api/v1/employees/[id]/activation-email/route";
import { GET as getEmployee, PATCH as patchEmployee } from "../app/api/v1/employees/[id]/route";
import { GET as listTerms, POST as addTerms } from "../app/api/v1/employees/[id]/terms/route";
import { POST as createEmployee } from "../app/api/v1/employees/route";
import { GET as getMe } from "../app/api/v1/me/route";
import { GET as listPayslips } from "../app/api/v1/pay-runs/[period]/payslips/route";
import { POST as finalise } from "../app/api/v1/pay-runs/route";
import { GET as preview } from "../app/api/v1/payroll/preview/[period]/route";
import { PUT as saveSchedule } from "../app/api/v1/settings/attendance/route";
import { getDatabase } from "../server/db/client";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));
verifyToken.mockImplementation(async (token: string) => {
  const [uid, email = ""] = token.split("|");
  return { uid, email, emailVerified: true };
});
vi.stubGlobal("fetch", async () => Response.json([
  { date: "2026-11-30", localName: "Test Day", countryCode: "SZ", global: true },
]));
const emails = vi.spyOn(console, "info").mockImplementation(() => {});

const at = (time: string) => vi.setSystemTime(new Date(time));
beforeEach(() => at("2026-11-10T08:00:00Z"));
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

const OWNER = "people-owner|owner@people.example.test";
const WORKER = "people-worker|worker@people.example.test";
const STRANGER = "kopano-owner";
let workerId: string;
let colleagueId: string;

type Row = { fullName: string; grossMinor: number };
const month = async (period: string) => (await call(preview, OWNER, undefined, { period })).json;
const gross = async (period: string) =>
  (await month(period)).rows.find((row: Row) => row.fullName === "Worker")?.grossMinor;
const change = (id: string, body: unknown, token = OWNER) => call(patchEmployee, token, body, { id });
const raise = (validFrom: string, basicSalaryMinor: number, token = OWNER, jobTitle = "Clerk") =>
  call(addTerms, token, { validFrom, jobTitle, basicSalaryMinor }, { id: workerId });

beforeAll(async () => {
  at("2026-11-10T08:00:00Z");
  await call(createCompany, OWNER, { name: "People Company" });
  await call(setUpCompany, OWNER, { color: "blue", corners: "square", countryCode: "SZ" });
  const hire = async (fullName: string, email: string) => (await call(createEmployee, OWNER, {
    fullName, email, idNumber: "FAKE-1", jobTitle: "Clerk", startDate: "2026-01-05", basicSalaryMinor: 500_000,
  })).json.id as string;
  workerId = await hire("Worker", "worker@people.example.test");
  colleagueId = await hire("Colleague", "colleague@people.example.test");
});

describe("activation emails", () => {
  it("sends the link to the employee's own work email", async () => {
    const reply = await call(emailActivation, OWNER, {}, { id: workerId });
    expect(reply.json).toEqual({ sentTo: "worker@people.example.test" });
    expect(emails.mock.lastCall![0]).toContain("Email to worker@people.example.test");
    expect(emails.mock.lastCall![0]).toContain(`/activate?employeeId=${workerId}`);
  });

  it("is refused for other companies, and after three in a day", async () => {
    expect((await call(emailActivation, STRANGER, {}, { id: workerId })).code).toBe("not_found");
    await call(emailActivation, OWNER, {}, { id: workerId });
    await call(emailActivation, OWNER, {}, { id: workerId });
    expect((await call(emailActivation, OWNER, {}, { id: workerId })).code).toBe("too_many_emails");
  });

  it("is refused once the employee has a login", async () => {
    await call(activate, WORKER, { employeeId: workerId });
    expect((await call(emailActivation, OWNER, {}, { id: workerId })).code).toBe("already_activated");
    expect((await call(emailActivation, WORKER, {}, { id: colleagueId })).code).toBe("not_allowed");
  });
});

describe("changing a job or salary", () => {
  it("pays the new salary from its month, and never changes a finished one", async () => {
    const october = await month("2026-10");
    const body = { period: "2026-10", fingerprint: october.fingerprint, confirmed: true };
    expect((await call(finalise, OWNER, body)).json.alreadyFinalized).toBe(false);

    expect((await raise("2026-12-01", 700_000, OWNER, "Senior clerk")).json.basicSalaryMinor).toBe(500_000); // not yet
    expect([await gross("2026-11"), await gross("2026-12")]).toEqual([500_000, 700_000]);
    await raise("2026-09-01", 600_000); // backdated
    expect([await gross("2026-10"), await gross("2026-11")]).toEqual([500_000, 600_000]);
  });

  it("keeps a history, where a later entry corrects one for the same day", async () => {
    await raise("2026-12-01", 650_000, OWNER, "Senior clerk");
    expect(await gross("2026-12")).toBe(650_000);
    const { terms } = (await call(listTerms, OWNER, undefined, { id: workerId })).json;
    expect(terms.map((entry: { validFrom: string; basicSalaryMinor: number }) => [entry.validFrom, entry.basicSalaryMinor]))
      .toEqual([["2026-12-01", 650_000], ["2026-09-01", 600_000], ["2026-01-05", 500_000]]);
  });

  it("refuses employees, other companies and bad values", async () => {
    expect((await raise("2026-12-01", 9_000_000, WORKER)).code).toBe("not_allowed");
    expect((await call(listTerms, WORKER, undefined, { id: workerId })).code).toBe("not_allowed");
    expect((await raise("2026-12-01", 1, STRANGER)).code).toBe("not_found");
    expect((await call(listTerms, STRANGER, undefined, { id: workerId })).code).toBe("not_found");
    expect((await raise("2025-12-31", 1)).json.error.message).toMatch(/before the employee's start date/);
    expect((await raise("2026-12-01", -1)).code).toBe("invalid_input");
  });
});

describe("leaving", () => {
  it("keeps access until the last day, and pays that month", async () => {
    const reply = await change(workerId, { leavingDate: "2026-11-20" });
    expect(reply.json).toMatchObject({ status: "active", leavingDate: "2026-11-20" });
    expect((await call(getMe, WORKER)).status).toBe(200);
    const november = await month("2026-11");
    expect(november.rows).toHaveLength(2);
    expect(november.partMonth).toEqual(["Worker"]);
    expect((await month("2026-12")).rows.map((row: Row) => row.fullName)).toEqual(["Colleague"]);

    at("2026-11-20T21:59:00Z"); // still the 20th in Eswatini
    expect((await call(getMe, WORKER)).status).toBe(200);
    at("2026-11-20T22:01:00Z");
    expect((await call(getMe, WORKER)).code).toBe("employee_inactive");
    expect((await call(getEmployee, OWNER, undefined, { id: workerId })).json.status).toBe("inactive");
  });

  it("still pays the last month when access ends at once", async () => {
    await change(colleagueId, { status: "inactive", leavingDate: "2026-11-05" });
    const { fingerprint } = await month("2026-11");
    await call(finalise, OWNER, { period: "2026-11", fingerprint, confirmed: true });
    const { payslips } = (await call(listPayslips, OWNER, undefined, { period: "2026-11" })).json;
    expect(payslips.map((slip: Row) => slip.fullName)).toEqual(["Colleague", "Worker"]);
  });

  it("shows leavers in attendance only while they worked", async () => {
    await call(saveSchedule, OWNER, { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: 8 });
    at("2026-11-25T08:00:00Z");
    const names = async (day: string) =>
      (await call(summary, OWNER, undefined, { day })).json.rows.map((row: Row) => row.fullName);
    expect(await names("2026-11-05")).toEqual(["Colleague", "Worker"]);
    expect(await names("2026-11-06")).toEqual(["Worker"]);
    expect(await names("2026-11-23")).toEqual([]);
  });

  it("can be undone, and refuses a day before they started", async () => {
    expect((await change(workerId, { leavingDate: "2026-01-04" })).json.error.message).toMatch(/before the start date/);
    expect((await change(workerId, { leavingDate: "2026-11-20" }, WORKER)).code).toBe("not_allowed");
    expect((await change(colleagueId, { status: "active" })).json).toMatchObject({ status: "active", leavingDate: null });
  });
});
