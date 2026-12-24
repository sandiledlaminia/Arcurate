// Tests inviting, joining, changing and removing team members, using real
// PostgreSQL. A "token" is "uid|email". A "!" at the end means the email is
// not verified.

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { GET as listEmployees, POST as createEmployee } from "../app/api/v1/employees/route";
import { POST as join } from "../app/api/v1/invitation/route";
import { GET as listLeave } from "../app/api/v1/leave-requests/route";
import { GET as getMe } from "../app/api/v1/me/route";
import { POST as cancel } from "../app/api/v1/team/invitations/[id]/cancel/route";
import { POST as invite } from "../app/api/v1/team/invitations/route";
import { POST as remove } from "../app/api/v1/team/members/[uid]/remove/route";
import { PATCH as changeRole } from "../app/api/v1/team/members/[uid]/route";
import { GET as getTeam } from "../app/api/v1/team/route";
import { getDatabase } from "../server/db/client";
import { teamInvitations } from "../server/db/schema";
import { inUserTransaction } from "../server/db/transaction";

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
    expect(team.members.map((member: { role: string }) => member.role)).toEqual(["owner", "payroll"]);
    expect(team.invitations).toEqual([]);
  });

  it("is only for the owner", async () => {
    await addMember("office");
    for (const token of [person("office"), person("helper"), WORKER]) {
      expect((await inviteAs(token, "friend")).code).toBe("not_allowed");
      expect((await call(getTeam, token)).code).toBe("not_allowed");
      expect((await call(changeRole, token, { role: "payroll" }, { uid: "team-office" })).code).toBe("not_allowed");
      expect((await call(remove, token, {}, { uid: "team-office" })).code).toBe("not_allowed");
    }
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
    expect((await inviteAs(OWNER, "worker")).json.error.message).toMatch(/different email/);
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
