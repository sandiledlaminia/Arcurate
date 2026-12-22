// Tests the steps every API route goes through, using real PostgreSQL.
// Token checking is replaced here; server/auth/verify-token.emulator.test.ts
// covers it against the Firebase emulator.

import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GET as getMe } from "../app/api/v1/me/route";
import { Problem } from "../domain/errors";
import { apiRoute } from "../server/api/route";
import type { ApiErrorBody } from "../server/api/errors";
import { getDatabase } from "../server/db/client";
import { employees } from "../server/db/schema";
import { KOPANO, SIBANE } from "../server/db/seed-data";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));

afterAll(() => getDatabase().$client.end());
afterEach(() => vi.restoreAllMocks());

// The "token" is just the user's ID, with "!" for an unverified email.
verifyToken.mockImplementation(async (token: string) => {
  if (token === "expired") throw new Problem("signed_out", "session_invalid", "Your session is invalid or expired. Sign in again.");
  return { uid: token.replace("!", ""), email: "user@example.test", emailVerified: !token.endsWith("!") };
});

type Handler = (request: Request, route: { params: Promise<Record<string, never>> }) => Promise<Response>;

function call(handler: Handler, token?: string, init: RequestInit = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  return handler(new Request("http://localhost/api/v1/test", { ...init, headers }), { params: Promise.resolve({}) });
}

async function errorOf(response: Response) {
  return ((await response.json()) as ApiErrorBody).error;
}

describe("GET /api/v1/me", () => {
  it.each(["owner", "payroll", "hr"])("returns the company and role for %s", async (role) => {
    const response = await call(getMe, `sibane-${role}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      role, employee: null, company: { id: SIBANE.id, name: "Sibane Traders", currency: "SZL" },
    });
  });

  it("returns the employee's own record", async () => {
    expect(await (await call(getMe, "kopano-employee")).json()).toMatchObject({
      role: "employee",
      company: { id: KOPANO.id },
      employee: { id: KOPANO.people[0].id, fullName: "Kagiso Example" },
    });
  });

  it.each([
    ["no token", undefined, 401, "sign_in_required"],
    ["an expired token", "expired", 401, "session_invalid"],
    ["a user with no company", "stranger", 403, "not_linked"],
    ["an inactive employee", "sibane-inactive", 403, "employee_inactive"],
    ["an employee with an unverified email", "sibane-employee!", 403, "email_not_verified"],
  ])("refuses %s", async (_case, token, status, code) => {
    const response = await call(getMe, token);
    expect(response.status).toBe(status);
    expect((await errorOf(response)).code).toBe(code);
  });
});

describe("apiRoute", () => {
  const listEmployees = apiRoute({ permission: "employees.read" }, ({ tx }) =>
    tx.select({ companyId: employees.companyId }).from(employees));

  it("limits an unfiltered query to the user's own company", async () => {
    const found = (await (await call(listEmployees, "kopano-hr")).json()) as { companyId: string }[];
    expect(found).toHaveLength(KOPANO.people.length);
    expect(found.every((row) => row.companyId === KOPANO.id)).toBe(true);
  });

  it("refuses a role without permission", async () => {
    const response = await call(listEmployees, "sibane-employee");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("not_allowed");
  });

  it("checks for ended sessions on writes only", async () => {
    verifyToken.mockClear();
    await call(listEmployees, "sibane-hr");
    await call(listEmployees, "sibane-hr", { method: "POST" });
    expect(verifyToken.mock.calls.map((args) => args[1])).toEqual([false, true]);
  });

  const rename = apiRoute(
    { permission: "company.update", body: z.object({ name: z.string().min(1, "Enter a name.") }) },
    async ({ body }) => body
  );

  it("names the fields that are invalid", async () => {
    const response = await call(rename, "sibane-owner", { method: "POST", body: JSON.stringify({ name: "" }) });
    expect(response.status).toBe(400);
    expect(await errorOf(response)).toMatchObject({ code: "invalid_input", fields: { name: "Enter a name." } });
  });

  it("refuses broken and oversized bodies", async () => {
    expect((await errorOf(await call(rename, "sibane-owner", { method: "POST", body: "{" }))).code).toBe("invalid_json");
    const large = JSON.stringify({ name: "x".repeat(100_001) });
    expect((await errorOf(await call(rename, "sibane-owner", { method: "POST", body: large }))).code).toBe("body_too_large");
  });

  it("hides unexpected errors, keeps private values out of the log, and undoes changes", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = apiRoute({ permission: "employees.create" }, async ({ tx, actor }) => {
      const person = { companyId: actor.companyId, fullName: "Private Name", idNumber: "SECRET-ID", startDate: "2026-01-01" };
      await tx.insert(employees).values({ ...person, email: "same@example.test" });
      await tx.insert(employees).values({ ...person, email: "same@example.test" });
    });
    const response = await call(broken, "sibane-owner", { method: "POST" });
    expect(response.status).toBe(500);
    const error = await errorOf(response);
    expect(error).toMatchObject({ code: "internal_error", message: "Something went wrong. Please try again." });
    expect(response.headers.get("x-request-id")).toBe(error.requestId);

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain(error.requestId);
    expect(logged).toContain("23505"); // PostgreSQL's code for a duplicate
    expect(logged).not.toMatch(/SECRET-ID|Private Name|same@example/);

    const list = (await (await call(listEmployees, "sibane-owner")).json()) as unknown[];
    expect(list).toHaveLength(SIBANE.people.length);
  });
});
