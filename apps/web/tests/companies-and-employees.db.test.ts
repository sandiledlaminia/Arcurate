// Tests the phase 2 routes for every role, using real PostgreSQL.
// They work on a new company, so the shared seed data is not changed.
// Token checking is replaced here: a "token" is "uid|email", with "!" at the
// end when the email is not verified.

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { GET as getCompany, PATCH as patchCompany } from "../app/api/v1/company/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { DELETE as deletePayItem } from "../app/api/v1/employees/[id]/pay-items/[itemId]/route";
import { POST as addPayItem } from "../app/api/v1/employees/[id]/pay-items/route";
import { GET as getEmployee, PATCH as patchEmployee } from "../app/api/v1/employees/[id]/route";
import { GET as listEmployees, POST as createEmployee } from "../app/api/v1/employees/route";
import { GET as getMe } from "../app/api/v1/me/route";
import * as appearance from "../app/api/v1/settings/appearance/route";
import * as attendance from "../app/api/v1/settings/attendance/route";
import * as calendar from "../app/api/v1/settings/calendar/route";
import * as leaveTypes from "../app/api/v1/settings/leave-types/route";
import * as notifications from "../app/api/v1/settings/notifications/route";
import * as payroll from "../app/api/v1/settings/payroll/route";
import type { Employee } from "../domain/employees/employee";
import { ESWATINI } from "../domain/countries/eswatini";
import { officialRates } from "../domain/payroll/pack";
import { serializePayrollSettings } from "../domain/payroll/settings";
import { getDatabase } from "../server/db/client";
import { memberships, payItems } from "../server/db/schema";
import { KOPANO, SIBANE } from "../server/db/seed-data";
import { enterCompany, inUserTransaction } from "../server/db/transaction";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));
verifyToken.mockImplementation(async (token: string) => {
  const [uid, email = ""] = token.replace("!", "").split("|");
  return { uid, email, emailVerified: !token.endsWith("!") };
});

afterAll(() => getDatabase().$client.end());

// Handlers have different "params" types, so tests accept any of them.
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

const OWNER = "new-owner|owner@new.example.test";
const PAYROLL = "new-payroll|payroll@new.example.test";
const HR = "new-hr|hr@new.example.test";
const EMPLOYEE = "new-employee|worker@new.example.test";
const TOKENS = { owner: OWNER, payroll: PAYROLL, hr: HR, employee: EMPLOYEE };

const person = (email: string, fullName = "Worker Example") => ({
  fullName, email, idNumber: "FAKE-9", jobTitle: "Clerk", startDate: "2026-01-05", basicSalaryMinor: 500_000,
});

let companyId: string;
let workerId: string;
let colleagueId: string;

beforeAll(async () => {
  companyId = (await call(createCompany, OWNER, { name: "  New Company  " })).json.companyId;
  await inUserTransaction("new-owner", async (tx) => {
    await enterCompany(tx, companyId);
    await tx.insert(memberships).values([
      { firebaseUid: "new-payroll", companyId, email: "payroll@new.example.test", role: "payroll" },
      { firebaseUid: "new-hr", companyId, email: "hr@new.example.test", role: "hr" },
    ]);
  });
});

describe("sign-up and set-up", () => {
  it("creates one company, even when sent twice", async () => {
    const again = await call(createCompany, OWNER, { name: "Second Company" });
    expect(again.json.companyId).toBe(companyId);
    expect((await call(getMe, OWNER)).json).toMatchObject({
      role: "owner", company: { id: companyId, name: "New Company", status: "setup", currency: null },
    });
  });

  it("creates one company when two requests arrive together", async () => {
    const both = await Promise.all([1, 2].map(() =>
      call(createCompany, "twice|twice@example.test", { name: "Twice" })));
    expect(both.map((reply) => reply.status)).toEqual([200, 200]);
    expect(both[0].json.companyId).toBe(both[1].json.companyId);
  });

  it("refuses employees, and any company ID or role sent by the browser", async () => {
    expect((await call(createCompany, "sibane-employee|employee@sibane.example.test", { name: "Mine" })).code)
      .toBe("already_linked");
    expect((await call(createCompany, "sneaky|s@example.test", { name: "X", companyId: SIBANE.id })).code)
      .toBe("invalid_input");
  });

  it("needs set-up before employees can be added", async () => {
    expect((await call(createEmployee, OWNER, person("early@new.example.test"))).code).toBe("setup_required");
  });

  const setup = { color: "green", corners: "rounded", countryCode: "SZ" };

  it.each(["payroll", "hr"] as const)("refuses set-up by %s", async (role) => {
    expect((await call(setUpCompany, TOKENS[role], setup)).status).toBe(403);
  });

  it("refuses an unknown country", async () => {
    expect((await call(setUpCompany, OWNER, { ...setup, countryCode: "XX" })).status).toBe(400);
  });

  it("takes the currency, time zone and language from the country, once only", async () => {
    expect((await call(setUpCompany, OWNER, setup)).status).toBe(200);
    expect((await call(getMe, OWNER)).json.company).toMatchObject({
      status: "active", countryCode: "SZ", currency: "SZL", timeZone: "Africa/Mbabane", language: "en",
    });
    expect((await call(appearance.GET, HR)).json).toEqual({ color: "green", corners: "rounded" });
    expect((await call(calendar.GET, HR)).json.countryCode).toBe("SZ");
    expect((await call(setUpCompany, OWNER, { ...setup, countryCode: "BW" })).code).toBe("already_set_up");
  });
});

describe("employees", () => {
  it("lets every administrator add employees", async () => {
    const worker = await call(createEmployee, OWNER, person("Worker@New.example.test"));
    expect(worker.json).toMatchObject({
      email: "worker@new.example.test", status: "active", currency: "SZL", basicSalaryMinor: 500_000, payItems: [],
    });
    workerId = worker.json.id;
    colleagueId = (await call(createEmployee, HR, person("colleague@new.example.test", "Another Example"))).json.id;
    expect((await call(createEmployee, PAYROLL, person("third@new.example.test", "Third Example"))).status).toBe(200);

    const names = (await call(listEmployees, PAYROLL)).json.employees.map((one: Employee) => one.fullName);
    expect(names).toEqual(["Another Example", "Third Example", "Worker Example"]);
  });

  it("refuses an email already in use in this company, but not in another", async () => {
    expect((await call(createEmployee, OWNER, person("WORKER@new.example.test"))).code).toBe("email_taken");
    expect((await call(patchEmployee, OWNER, { email: "worker@new.example.test" }, { id: colleagueId })).code)
      .toBe("email_taken");
    expect((await call(createEmployee, OWNER, person("employee@sibane.example.test", "Fourth Example"))).status)
      .toBe(200);
  });

  it("refuses part-cent and negative salaries", async () => {
    for (const basicSalaryMinor of [-1, 10.5]) {
      const reply = await call(createEmployee, OWNER, { ...person("bad@new.example.test"), basicSalaryMinor });
      expect(reply.json.error).toMatchObject({ code: "invalid_input", message: "Enter a valid salary." });
    }
  });

  it("cannot see or change another company's employee", async () => {
    const id = KOPANO.people[0].id;
    expect((await call(getEmployee, OWNER, undefined, { id })).status).toBe(404);
    expect((await call(patchEmployee, OWNER, { status: "inactive" }, { id })).status).toBe(404);
    expect((await call(addPayItem, OWNER, { name: "X", kind: "earning", taxable: true, amountMinor: 1 }, { id })).status)
      .toBe(404);
    expect((await call(deletePayItem, OWNER, undefined, { id, itemId: KOPANO.payItemId })).status).toBe(404);
    const theirs = await call(getEmployee, "kopano-owner", undefined, { id });
    expect(theirs.json).toMatchObject({ status: "active", payItems: [{ id: KOPANO.payItemId }] });
  });

  it("treats a badly formed ID as not found", async () => {
    expect((await call(getEmployee, OWNER, undefined, { id: "not-an-id" })).status).toBe(404);
  });
});

describe("activation", () => {
  it("refuses an unverified, different, or inactive employee's email", async () => {
    const body = { employeeId: workerId };
    expect((await call(activate, `${EMPLOYEE}!`, body)).code).toBe("email_not_verified");
    expect((await call(activate, "other|other@example.test", body)).code).toBe("activation_refused");
    await call(patchEmployee, HR, { status: "inactive" }, { id: workerId });
    expect((await call(activate, EMPLOYEE, body)).code).toBe("activation_refused");
    await call(patchEmployee, HR, { status: "active" }, { id: workerId });
  });

  it("links the employee once, and ignores repeats", async () => {
    const body = { employeeId: workerId };
    expect((await call(activate, EMPLOYEE, body)).json).toEqual({ companyId, employeeId: workerId });
    expect((await call(activate, EMPLOYEE, body)).status).toBe(200);
    expect((await call(activate, EMPLOYEE, { employeeId: colleagueId })).code).toBe("already_linked");
    expect((await call(getMe, EMPLOYEE)).json).toMatchObject({
      role: "employee", company: { id: companyId }, employee: { id: workerId, jobTitle: "Clerk" },
    });
  });

  it("never links a second login to the same employee", async () => {
    // HR could otherwise change the email to their own and read the payslips.
    await call(patchEmployee, HR, { email: "second@new.example.test" }, { id: workerId });
    const reply = await call(activate, "second|second@new.example.test", { employeeId: workerId });
    expect(reply.code).toBe("already_activated");
    expect((await call(getMe, EMPLOYEE)).status).toBe(200); // the first login still works
    await call(patchEmployee, HR, { email: EMPLOYEE.split("|")[1] }, { id: workerId });
  });

  it("refuses to turn an owner into an employee", async () => {
    expect((await call(activate, OWNER, { employeeId: workerId })).code).toBe("already_linked");
  });
});

describe("what an employee may do", () => {
  it("reads their own record and nobody else's", async () => {
    expect((await call(getEmployee, EMPLOYEE, undefined, { id: workerId })).json.id).toBe(workerId);
    expect((await call(getEmployee, EMPLOYEE, undefined, { id: colleagueId })).status).toBe(404);
  });

  it("cannot list, add or change employees", async () => {
    const item = { name: "Bonus", kind: "earning", taxable: true, amountMinor: 1 };
    const params = { id: workerId };
    const replies = [
      await call(listEmployees, EMPLOYEE),
      await call(createEmployee, EMPLOYEE, person("friend@new.example.test")),
      await call(patchEmployee, EMPLOYEE, { status: "active" }, params),
      await call(addPayItem, EMPLOYEE, item, params),
      await call(deletePayItem, EMPLOYEE, undefined, { ...params, itemId: SIBANE.payItemId }),
    ];
    expect(replies.map((reply) => reply.code)).toEqual(Array(5).fill("not_allowed"));
  });

  it("loses access as soon as they are deactivated", async () => {
    await call(patchEmployee, OWNER, { status: "inactive" }, { id: workerId });
    expect((await call(getMe, EMPLOYEE)).code).toBe("employee_inactive");
    await call(patchEmployee, OWNER, { status: "active" }, { id: workerId });
    expect((await call(getMe, EMPLOYEE)).status).toBe(200);
  });
});

describe("pay items", () => {
  const item = { name: "Transport", kind: "earning", taxable: true, amountMinor: 25_000 };

  it.each(["owner", "payroll", "hr"] as const)("can be added and removed by %s", async (role) => {
    const params = { id: colleagueId };
    const added = await call(addPayItem, TOKENS[role], item, params);
    expect(added.json.payItems).toMatchObject([{ ...item, reducesTaxable: false }]);
    // The same item again changes nothing.
    expect((await call(addPayItem, TOKENS[role], item, params)).json.payItems).toHaveLength(1);
    const itemId = added.json.payItems[0].id;
    expect((await call(deletePayItem, TOKENS[role], undefined, { ...params, itemId })).json.payItems).toEqual([]);
  });

  it("keeps removed items on record", async () => {
    const kept = await inUserTransaction("new-owner", async (tx) => {
      await enterCompany(tx, companyId);
      return tx.select().from(payItems);
    });
    expect(kept).toHaveLength(3);
    expect(kept.every((row) => row.endedAt !== null)).toBe(true);
  });

  it("stops at 30, even when added at the same time", async () => {
    const replies = await Promise.all(Array.from({ length: 32 }, (_, index) =>
      call(addPayItem, OWNER, { ...item, name: `Item ${index}` }, { id: colleagueId })));
    expect(replies.filter((reply) => reply.status === 200)).toHaveLength(30);
    expect(replies.filter((reply) => reply.code === "too_many_pay_items")).toHaveLength(2);
  });
});

describe("company profile", () => {
  const profile = { name: "Renamed", contactEmail: "hello@new.example.test", contactPhone: "123", address: "Main St" };

  it("is changed by the owner only", async () => {
    for (const token of [PAYROLL, HR, EMPLOYEE]) {
      expect((await call(patchCompany, token, profile)).code).toBe("not_allowed");
    }
    expect((await call(patchCompany, OWNER, profile)).json).toMatchObject({ id: companyId, ...profile });
    expect((await call(getCompany, EMPLOYEE)).json.name).toBe("Renamed");
    expect((await call(getCompany, "sibane-owner")).json.name).toBe("Sibane Traders");
  });
});

describe("settings", () => {
  const today = new Date().toISOString().slice(0, 10);
  const payrollRates = {
    asOf: today,
    settings: serializePayrollSettings({ ...officialRates(ESWATINI, today).settings, contributionBase: "gross" }),
  };
  // path, routes, a valid value, who may read, who may change
  const cases = [
    ["appearance", appearance, { color: "red", corners: "square" }, "owner payroll hr employee", "owner hr"],
    ["leave-types", leaveTypes, { sickEnabled: false, otherEnabled: true }, "owner payroll hr employee", "owner hr"],
    ["calendar", calendar, { weekStartsOn: 0, includeWeekendsInLeaveDayCount: false, countryCode: "" },
      "owner payroll hr employee", "owner payroll hr"],
    ["attendance", attendance, { startTime: "07:30", workdays: [1, 2, 6], dailyHours: 7.5 }, "owner hr", "owner hr"],
    ["notifications", notifications, { inAppLeaveRequests: false }, "owner hr", "owner hr"],
    ["payroll", payroll, payrollRates, "owner payroll hr", "owner payroll hr"],
  ] as const;

  it.each(cases)("%s: only the right roles can read and change it", async (name, routes, value, readers, writers) => {
    for (const role of ["owner", "payroll", "hr", "employee"] as const) {
      const read = await call(routes.GET, TOKENS[role]);
      expect(read.status, `${role} reading`).toBe(readers.split(" ").includes(role) ? 200 : 403);
      const write = await call(routes.PUT, TOKENS[role], value);
      expect(write.status, `${role} changing`).toBe(writers.split(" ").includes(role) ? 200 : 403);
    }
    const saved = (await call(routes.GET, OWNER)).json;
    if (name === "payroll") expect(saved.settings.contributionBase).toBe("gross");
    else expect(saved).toEqual(value);
  });

  it.each(cases)("%s: refuses values that make no sense", async (_name, routes) => {
    expect((await call(routes.PUT, OWNER, { unexpected: true })).status).toBe(400);
  });

  it("has no attendance schedule until one is saved", async () => {
    expect((await call(attendance.GET, "twice|twice@example.test")).json).toBeNull();
  });

  it("offers no payroll settings where there are no payroll rules", async () => {
    expect((await call(payroll.GET, "kopano-owner")).json.settings).toBeNull();
    expect((await call(payroll.PUT, "kopano-owner", payrollRates)).code).toBe("payroll_unavailable");
  });
});
