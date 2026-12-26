// Tests inviting, joining, changing and removing team members, using real
// PostgreSQL. A "token" is "uid|email". A "!" at the end means the email is
// not verified.

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { GET as listEmployees, POST as createEmployee } from "../app/api/v1/employees/route";
import { POST as join } from "../app/api/v1/invitation/route";
import { POST as reviewRecord } from "../app/api/v1/attendance/records/[id]/review/route";
import { GET as listRecords } from "../app/api/v1/attendance/records/route";
import { DELETE as endPayItem } from "../app/api/v1/employees/[id]/pay-items/[itemId]/route";
import { POST as addPayItem } from "../app/api/v1/employees/[id]/pay-items/route";
import { POST as addTerms } from "../app/api/v1/employees/[id]/terms/route";
import { POST as clock } from "../app/api/v1/me/attendance/route";
import { PATCH as changeEmployee } from "../app/api/v1/employees/[id]/route";
import { POST as reviewLeave } from "../app/api/v1/leave-requests/[id]/review/route";
import { GET as listNotifications } from "../app/api/v1/leave-notifications/route";
import { GET as listLeave } from "../app/api/v1/leave-requests/route";
import { POST as requestLeave } from "../app/api/v1/me/leave-requests/route";
import { GET as listOwnPayslips } from "../app/api/v1/me/payslips/route";
import { GET as readPayroll } from "../app/api/v1/payroll/preview/[period]/route";
import { GET as getMe } from "../app/api/v1/me/route";
import { POST as cancel } from "../app/api/v1/team/invitations/[id]/cancel/route";
import { POST as invite } from "../app/api/v1/team/invitations/route";
import { POST as addToTeam } from "../app/api/v1/team/members/route";
import { POST as remove } from "../app/api/v1/team/members/[uid]/remove/route";
import { PATCH as changeRole } from "../app/api/v1/team/members/[uid]/route";
import { GET as getTeam } from "../app/api/v1/team/route";
import { getDatabase } from "../server/db/client";
import { memberships, teamInvitations } from "../server/db/schema";
import { enterCompany, inUserTransaction } from "../server/db/transaction";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));
verifyToken.mockImplementation(async (token: string) => {
  const [uid, email = ""] = token.replace("!", "").split("|");
  return { uid, email, emailVerified: !token.endsWith("!") };
});

// Tests never send real email. The message is written to the log instead.
const emails = vi.spyOn(console, "info").mockImplementation(() => {});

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

const person = (name: string) => `team-${name}|${name}@team.example.test`;
const OWNER = person("owner");
const WORKER = person("worker");
const STRANGER = "kopano-owner"; // the owner of another company

let companyId: string;
let workerId: string;

const inviteAs = (token: string, name: string, role = "hr") =>
  call(invite, token, { email: `${name}@team.example.test`, role });
async function addMember(name: string, role = "hr") {
  const { id } = (await inviteAs(OWNER, name, role)).json;
  expect((await call(join, person(name), { invitationId: id })).status).toBe(200);
}

beforeAll(async () => {
  companyId = (await call(createCompany, OWNER, { name: "Team Company" })).json.companyId;
  await call(setUpCompany, OWNER, { color: "blue", corners: "square", countryCode: "SZ" });
  const { id } = (await call(createEmployee, OWNER, {
    fullName: "Worker", email: "worker@team.example.test", idNumber: "FAKE-1", jobTitle: "Clerk",
    startDate: "2026-01-05", basicSalaryMinor: 500_000,
  })).json;
  workerId = id;
  await call(activate, WORKER, { employeeId: id });
});

describe("inviting", () => {
  it("gives the invited person exactly the role they were offered", async () => {
    const { json: { emailed, ...invitation } } = await call(invite, OWNER, { email: " Helper@Team.example.test ", role: "payroll" });
    expect(invitation).toMatchObject({ email: "helper@team.example.test", role: "payroll" });
    expect((await call(getTeam, OWNER)).json.invitations).toContainEqual(invitation);
    expect(emailed).toBe(true);
    expect(emails.mock.lastCall![0]).toContain("Email to helper@team.example.test");
    expect(emails.mock.lastCall![0]).toContain(`/join?invitationId=${invitation.id}`);

    expect((await call(join, person("helper"), { invitationId: invitation.id })).json).toEqual({ companyId });
    expect((await call(join, person("helper"), { invitationId: invitation.id })).status).toBe(200); // a retry
    expect((await call(getMe, person("helper"))).json).toMatchObject({ role: "payroll", company: { id: companyId } });
    expect((await call(listLeave, person("helper"))).code).toBe("not_allowed"); // payroll may not see leave

    const team = (await call(getTeam, OWNER)).json;
    expect(team.candidates).toEqual([{ employeeId: workerId, fullName: "Worker", email: "worker@team.example.test" }]);
    expect(team.members.map((member: { role: string }) => member.role)).toEqual(["owner", "payroll"]);
    expect(team.invitations).toEqual([]);
  });

  it("is not for payroll or employees, and only the owner changes or removes people", async () => {
    await addMember("office");
    for (const token of [person("office"), person("helper"), WORKER]) {
      if (token !== person("office")) {
        expect((await inviteAs(token, "friend")).code).toBe("not_allowed");
        expect((await call(getTeam, token)).code).toBe("not_allowed");
        expect((await call(addToTeam, token, { employeeId: workerId, role: "hr" })).code).toBe("not_allowed");
      }
      expect((await call(changeRole, token, { role: "payroll" }, { uid: "team-office" })).code).toBe("not_allowed");
      expect((await call(remove, token, {}, { uid: "team-office" })).code).toBe("not_allowed");
    }
  });

  it("lets HR invite HR, but do nothing with payroll access", async () => {
    const HR = person("office");
    const { id } = (await inviteAs(HR, "colleague")).json;
    expect((await call(join, person("colleague"), { invitationId: id })).status).toBe(200);
    expect((await call(getMe, person("colleague"))).json.role).toBe("hr");

    expect((await inviteAs(HR, "accountant", "payroll")).code).toBe("owner_only");
    const payroll = (await inviteAs(OWNER, "accountant", "payroll")).json;
    expect((await inviteAs(HR, "accountant")).code).toBe("owner_only"); // would replace it
    expect((await call(cancel, HR, {}, { id: payroll.id })).code).toBe("not_found");
    expect((await call(join, person("accountant"), { invitationId: payroll.id })).status).toBe(200);
  });

  it("stops emailing one person after three a day, but still makes the invitation", async () => {
    const replies = [];
    for (let i = 0; i < 4; i++) replies.push((await inviteAs(OWNER, "popular")).json);
    expect(replies.map((reply) => reply.emailed)).toEqual([true, true, true, false]);
    expect(replies[3].id).toBeTruthy();
  });

  it("cannot offer the owner role, or invite someone who is already in", async () => {
    expect((await inviteAs(OWNER, "boss", "owner")).code).toBe("invalid_input");
    expect((await inviteAs(OWNER, "office")).json.error.message).toMatch(/already on your team/);
    expect((await inviteAs(OWNER, "worker")).json.error.message).toMatch(/employee list/);
  });
});

describe("joining", () => {
  it("needs the invited email, and proof that it is theirs", async () => {
    const { id } = (await inviteAs(OWNER, "newcomer")).json;
    expect((await call(join, `${person("newcomer")}!`, { invitationId: id })).code).toBe("email_not_verified");
    expect((await call(join, person("thief"), { invitationId: id })).code).toBe("invitation_refused");
    expect((await call(join, WORKER, { invitationId: id })).code).toBe("invitation_refused");
    expect((await call(join, person("office"), { invitationId: id })).code).toBe("invitation_refused");
    expect((await call(getMe, person("thief"))).code).toBe("not_linked");
  });

  it("refuses a cancelled, replaced or expired invitation", async () => {
    const first = (await inviteAs(OWNER, "late")).json;
    const second = (await inviteAs(OWNER, "late", "payroll")).json;
    expect((await call(join, person("late"), { invitationId: first.id })).code).toBe("invitation_refused");
    expect((await call(cancel, STRANGER, {}, { id: second.id })).code).toBe("not_found");
    expect((await call(cancel, OWNER, {}, { id: second.id })).status).toBe(200);
    expect((await call(join, person("late"), { invitationId: second.id })).code).toBe("invitation_refused");

    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 15 * 24 * 60 * 60 * 1000);
    const old = (await inviteAs(OWNER, "late")).json;
    now.mockRestore();
    expect((await call(join, person("late"), { invitationId: old.id })).code).toBe("invitation_refused");
    expect((await inviteAs(OWNER, "late")).status).toBe(200); // an expired one does not block a new one
  });

  it("refuses someone who already belongs to a company", async () => {
    const { id } = (await call(invite, OWNER, { email: "owner@kopano.example.test", role: "hr" })).json;
    const reply = await call(join, "kopano-owner|owner@kopano.example.test", { invitationId: id });
    expect(reply.code).toBe("already_linked");
  });

  it("shows nobody else's invitations while joining", async () => {
    const seen = await inUserTransaction("anyone", async (tx) => {
      await tx.execute(sql`select set_config('app.invitation_email', 'newcomer@team.example.test', true)`);
      return tx.select({ email: teamInvitations.email }).from(teamInvitations);
    });
    expect(seen).toEqual([{ email: "newcomer@team.example.test" }]);
  });
});

describe("changing the team", () => {
  it("switches a role straight away", async () => {
    await addMember("mover", "payroll");
    expect((await call(changeRole, OWNER, { role: "hr" }, { uid: "team-mover" })).status).toBe(200);
    expect((await call(getMe, person("mover"))).json.role).toBe("hr");
  });

  it("removes access straight away, and can give it back", async () => {
    await addMember("leaver");
    expect((await call(listEmployees, person("leaver"))).status).toBe(200);
    expect((await call(remove, OWNER, {}, { uid: "team-leaver" })).status).toBe(200);
    expect((await call(listEmployees, person("leaver"))).code).toBe("access_removed");
    expect((await call(remove, OWNER, {}, { uid: "team-leaver" })).code).toBe("not_found");

    await addMember("leaver", "payroll");
    expect((await call(getMe, person("leaver"))).json.role).toBe("payroll");
  });

  it("protects the owner, employees and other companies", async () => {
    expect((await call(remove, OWNER, {}, { uid: "team-owner" })).code).toBe("owner_protected");
    expect((await call(changeRole, OWNER, { role: "hr" }, { uid: "team-owner" })).code).toBe("owner_protected");
    expect((await call(remove, OWNER, {}, { uid: "team-worker" })).code).toBe("not_found");
    expect((await call(remove, STRANGER, {}, { uid: "team-office" })).code).toBe("not_found");
    expect((await call(remove, OWNER, {}, { uid: "kopano-hr" })).code).toBe("not_found");
  });
});

describe("employees on the team", () => {
  const HR = person("office");
  const role = async () => (await call(getMe, WORKER)).json.role;
  const askLeave = async (token: string) => (await call(requestLeave, token, {
    leaveType: "annual", startDate: "2026-12-28", endDate: "2026-12-29", reason: "Rest",
  })).json.id as string;

  async function hire(name: string) {
    return (await call(createEmployee, OWNER, {
      fullName: name, email: `${name}@team.example.test`, idNumber: `FAKE-${name}`, jobTitle: "Clerk",
      startDate: "2026-01-05", basicSalaryMinor: 500_000,
    })).json.id as string;
  }

  it("lets HR give the HR role only, and the person keeps their portal", async () => {
    expect((await call(addToTeam, HR, { employeeId: workerId, role: "payroll" })).code).toBe("owner_only");
    expect((await call(listEmployees, WORKER)).code).toBe("not_allowed");
    expect((await call(addToTeam, HR, { employeeId: workerId, role: "hr" })).json).toEqual({ uid: "team-worker" });
    expect((await call(getMe, WORKER)).json).toMatchObject({ role: "hr", employee: { id: workerId } });
    expect((await call(listEmployees, WORKER)).status).toBe(200);
    expect((await call(listOwnPayslips, WORKER)).status).toBe(200);
    expect((await call(readPayroll, WORKER, undefined, { period: "2026-12" })).code).toBe("not_allowed");
    expect((await call(listOwnPayslips, HR)).code).toBe("not_allowed"); // not an employee

    const team = (await call(getTeam, OWNER)).json;
    expect(team.candidates).toEqual([]);
    expect(team.members).toContainEqual({
      uid: "team-worker", email: "worker@team.example.test", role: "hr",
      employee: { id: workerId, fullName: "Worker", hasLeft: false },
    });
    expect((await call(addToTeam, OWNER, { employeeId: workerId, role: "payroll" })).code).toBe("already_member");
  });

  it("stops people from reviewing their own leave", async () => {
    const own = await askLeave(WORKER);
    for (const status of ["approved", "declined"]) {
      expect((await call(reviewLeave, WORKER, { status }, { id: own })).code).toBe("own_request");
    }
    const notified = async (token: string) => (await call(listNotifications, token)).json.notifications.length;
    expect([await notified(WORKER), await notified(HR)]).toEqual([0, 1]);
    expect((await call(reviewLeave, HR, { status: "approved" }, { id: own })).status).toBe(200);
    expect((await call(reviewLeave, HR, { status: "approved" }, { id: own })).code).toBe("already_reviewed");
  });

  it("stops people from reviewing their own clock records", async () => {
    const tapped = await call(clock, WORKER, { requestId: crypto.randomUUID(), action: "check-in" });
    expect(tapped.status).toBe(200);
    const [record] = (await call(listRecords, WORKER)).json.records;
    expect(record.employeeId).toBe(workerId);
    for (const status of ["approved", "rejected"]) {
      expect((await call(reviewRecord, WORKER, { status }, { id: record.id })).code).toBe("own_record");
    }
    expect((await call(reviewRecord, HR, { status: "approved" }, { id: record.id })).status).toBe(200);
    expect((await call(reviewRecord, HR, { status: "approved" }, { id: record.id })).code).toBe("already_reviewed");
  });

  it("stops HR and payroll from changing their own pay, but not anyone else's", async () => {
    const raise = { validFrom: "2026-02-01", jobTitle: "Clerk", basicSalaryMinor: 900_000 };
    const bonus = { name: "Bonus", kind: "earning", taxable: true, reducesTaxable: false, amountMinor: 100_000 };
    const own = { id: workerId };
    const other = { id: await hire("neighbour") };
    const added = await call(addPayItem, OWNER, { ...bonus, name: "Loan", kind: "deduction", taxable: false }, own);
    const itemId = added.json.payItems[0].id;
    for (const role of ["hr", "payroll"]) {
      await call(changeRole, OWNER, { role }, { uid: "team-worker" });
      expect((await call(addTerms, WORKER, raise, own)).code).toBe("own_pay");
      expect((await call(addPayItem, WORKER, bonus, own)).code).toBe("own_pay");
      expect((await call(endPayItem, WORKER, undefined, { ...own, itemId })).code).toBe("own_pay");
      expect((await call(addTerms, WORKER, raise, other)).status).toBe(200);
      expect((await call(addPayItem, WORKER, bonus, other)).status).toBe(200);
    }
    expect((await call(addTerms, OWNER, raise, own)).json.basicSalaryMinor).toBe(900_000);
  });

  it("goes back to being only an employee when removed", async () => {
    expect((await call(changeRole, OWNER, { role: "payroll" }, { uid: "team-worker" })).status).toBe(200);
    expect(await role()).toBe("payroll");
    expect((await call(remove, HR, {}, { uid: "team-worker" })).code).toBe("not_allowed");
    expect((await call(remove, OWNER, {}, { uid: "team-worker" })).status).toBe(200);
    expect(await role()).toBe("employee");
    expect((await call(listEmployees, WORKER)).code).toBe("not_allowed");
    expect((await call(listOwnPayslips, WORKER)).status).toBe(200);
    expect((await call(remove, OWNER, {}, { uid: "team-worker" })).code).toBe("not_found");
  });

  it("ends all access when they leave, and only the owner can do that", async () => {
    await call(addToTeam, OWNER, { employeeId: workerId, role: "payroll" });
    const leave = (token: string, change: object) => call(changeEmployee, token, change, { id: workerId });
    expect((await leave(HR, { status: "inactive" })).code).toBe("owner_only");
    expect((await leave(HR, { leavingDate: "2026-12-01" })).code).toBe("owner_only");
    expect((await leave(HR, { email: "worker@team.example.test" })).status).toBe(200);
    expect((await leave(OWNER, { status: "inactive" })).status).toBe(200);
    expect((await call(listEmployees, WORKER)).code).toBe("employee_inactive");
    expect((await leave(HR, { status: "active" })).code).toBe("owner_only");
    expect((await leave(OWNER, { status: "active" })).status).toBe(200);
    expect((await call(listEmployees, `${WORKER}!`)).code).toBe("email_not_verified");
    await call(remove, OWNER, {}, { uid: "team-worker" });
  });

  it("needs an activated portal, in the same company", async () => {
    const id = await hire("fresh");
    expect((await call(addToTeam, OWNER, { employeeId: id, role: "hr" })).code).toBe("not_found");
    expect((await inviteAs(OWNER, "fresh")).code).toBe("activate_first");
    expect((await call(addToTeam, STRANGER, { employeeId: workerId, role: "hr" })).code).toBe("not_found");
    expect((await call(addToTeam, OWNER, { employeeId: workerId, role: "owner" })).code).toBe("invalid_input");
  });

  it("is also protected by the database itself", async () => {
    const change = (uid: string, values: Partial<typeof memberships.$inferInsert>) =>
      inUserTransaction("team-owner", async (tx) => {
        await enterCompany(tx, companyId);
        await tx.update(memberships).set(values).where(eq(memberships.firebaseUid, uid));
      });
    await expect(change("team-owner", { role: "hr" })).rejects.toThrow();
    await expect(change("team-worker", { role: "owner" })).rejects.toThrow();
    await expect(change("team-worker", { status: "removed" })).rejects.toThrow();
    await expect(change("team-worker", { employeeId: null })).rejects.toThrow();
    await expect(change("team-office", { role: "employee" })).rejects.toThrow(); // no employee record
  });
});
