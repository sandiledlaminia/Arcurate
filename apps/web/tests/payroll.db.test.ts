// Tests server payroll for every role, using real PostgreSQL and a new
// company. A "token" is "uid|email".

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as activate } from "../app/api/v1/activation/route";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { POST as addPayItem } from "../app/api/v1/employees/[id]/pay-items/route";
import { PATCH as patchEmployee } from "../app/api/v1/employees/[id]/route";
import { POST as createEmployee } from "../app/api/v1/employees/route";
import { GET as ownPayslips } from "../app/api/v1/me/payslips/route";
import { GET as onePayslip } from "../app/api/v1/pay-runs/[period]/payslips/[employeeId]/route";
import { GET as runPayslips } from "../app/api/v1/pay-runs/[period]/payslips/route";
import { GET as pastRuns, POST as finalise } from "../app/api/v1/pay-runs/route";
import { GET as preview } from "../app/api/v1/payroll/preview/[period]/route";
import { GET as getRates, PUT as putRates } from "../app/api/v1/settings/payroll/route";
import { serializePayrollSettings } from "../domain/payroll/settings";
import { getDatabase } from "../server/db/client";
import { memberships, payRuns } from "../server/db/schema";
import { enterCompany, inUserTransaction } from "../server/db/transaction";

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

const OWNER = "pay-owner|owner@pay.example.test";
const PAYROLL = "pay-payroll|payroll@pay.example.test";
const HR = "pay-hr|hr@pay.example.test";
const EMPLOYEE = "pay-worker|worker@pay.example.test";
const look = (period: string, token = PAYROLL) => call(preview, token, undefined, { period });
const run = async (period: string, token = PAYROLL) =>
  call(finalise, token, { period, fingerprint: (await look(period)).json.fingerprint, confirmed: true });

let companyId: string;
let workerId: string;
let colleagueId: string;

beforeAll(async () => {
  companyId = (await call(createCompany, OWNER, { name: "Pay Company" })).json.companyId;
  await call(setUpCompany, OWNER, { color: "blue", corners: "square", countryCode: "SZ" });
  await inUserTransaction("pay-owner", async (tx) => {
    await enterCompany(tx, companyId);
    await tx.insert(memberships).values([
      { firebaseUid: "pay-payroll", companyId, email: "payroll@pay.example.test", role: "payroll" },
      { firebaseUid: "pay-hr", companyId, email: "hr@pay.example.test", role: "hr" },
    ]);
  });
  const person = (fullName: string, email: string, basicSalaryMinor: number) => ({
    fullName, email, idNumber: "FAKE-1", jobTitle: "Clerk", startDate: "2026-01-05", basicSalaryMinor,
  });
  workerId = (await call(createEmployee, OWNER, person("Worker", "worker@pay.example.test", 1_000_000))).json.id;
  colleagueId = (await call(createEmployee, OWNER, person("Colleague", "colleague@pay.example.test", 300_000))).json.id;
  await call(activate, EMPLOYEE, { employeeId: workerId });
});

describe("preview", () => {
  it("uses each month's own rates", async () => {
    const contribution = async (period: string) =>
      (await look(period)).json.rows.map((row: { employeeContributionMinor: number }) => row.employeeContributionMinor);
    expect(await contribution("2026-12")).toEqual([15_000, 21_500]); // Colleague, Worker
    expect(await contribution("2027-01")).toEqual([15_000, 23_000]);
  });

  it("is for the owner and payroll only", async () => {
    expect((await look("2026-12", OWNER)).status).toBe(200);
    expect((await look("2026-12", HR)).code).toBe("not_allowed");
    expect((await look("2026-12", EMPLOYEE)).code).toBe("not_allowed");
  });

  it("leaves out people who start after the month", async () => {
    const names = async (period: string) =>
      (await look(period)).json.rows.map((row: { fullName: string }) => row.fullName);
    expect(await names("2025-12")).toEqual([]);
    expect(await names("2026-01")).toEqual(["Colleague", "Worker"]); // both started on 5 January
  });

  it("refuses an invalid month, and countries with no rules", async () => {
    expect((await look("2026-13")).code).toBe("invalid_period");
    expect((await look("2026-12", "kopano-owner")).code).toBe("payroll_unavailable");
  });
});

describe("finalising", () => {
  it("needs the right role and a confirmation", async () => {
    expect((await run("2026-11", HR)).code).toBe("not_allowed");
    expect((await run("2026-11", EMPLOYEE)).code).toBe("not_allowed");
    const { fingerprint } = (await look("2026-11")).json;
    expect((await call(finalise, PAYROLL, { period: "2026-11", fingerprint })).code).toBe("invalid_input");
  });

  it("refuses figures sent by the browser", async () => {
    const { fingerprint } = (await look("2026-11")).json;
    const reply = await call(finalise, PAYROLL, { period: "2026-11", fingerprint, confirmed: true, totals: { netMinor: 1 } });
    expect(reply.code).toBe("invalid_input");
  });

  it("asks for a new check if anything changed after the preview", async () => {
    const { fingerprint } = (await look("2026-11")).json;
    await call(addPayItem, OWNER, { name: "Transport", kind: "earning", taxable: true, amountMinor: 50_000 }, { id: workerId });
    const reply = await call(finalise, PAYROLL, { period: "2026-11", fingerprint, confirmed: true });
    expect(reply.code).toBe("figures_changed");
    expect((await call(runPayslips, PAYROLL, undefined, { period: "2026-11" })).json.payslips).toEqual([]);
  });

  it("creates one run when pressed several times at once", async () => {
    const { fingerprint, rows, totals } = (await look("2026-11")).json;
    const replies = await Promise.all([1, 2, 3].map(() =>
      call(finalise, PAYROLL, { period: "2026-11", fingerprint, confirmed: true })));
    expect(replies.map((reply) => reply.status)).toEqual([200, 200, 200]);
    expect(replies.filter((reply) => !reply.json.alreadyFinalized)).toHaveLength(1);

    const saved = await inUserTransaction("pay-owner", async (tx) => {
      await enterCompany(tx, companyId);
      return tx.select().from(payRuns);
    });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      period: "2026-11", packStatus: "draft", currency: "SZL", employeeCount: 2,
      totalNetMinor: totals.netMinor, createdBy: "pay-payroll",
    });
    const { payslips } = (await call(runPayslips, OWNER, undefined, { period: "2026-11" })).json;
    expect(payslips.map((slip: { netMinor: number }) => slip.netMinor))
      .toEqual(rows.map((row: { netMinor: number }) => row.netMinor));
    expect(payslips[1]).toMatchObject({
      fullName: "Worker", ratesLabel: "ESTIMATE-PAYROLL", lines: [{ name: "Transport", amountMinor: 50_000 }],
    });
  });

  it("leaves a finished month alone when pay changes later", async () => {
    const before = (await call(onePayslip, PAYROLL, undefined, { period: "2026-11", employeeId: workerId })).json;
    await call(addPayItem, OWNER, { name: "Bonus", kind: "earning", taxable: true, amountMinor: 99_000 }, { id: workerId });
    expect((await run("2026-11")).json.alreadyFinalized).toBe(true);
    expect((await call(onePayslip, PAYROLL, undefined, { period: "2026-11", employeeId: workerId })).json).toEqual(before);
    // The page shows the saved figures, not new ones that include the bonus.
    const finished = (await look("2026-11")).json;
    expect(finished.finalized).toBe(true);
    expect(finished.rows[1]).toMatchObject({ fullName: "Worker", netMinor: before.netMinor });
    expect(finished.totals.netMinor).toBe(finished.rows[0].netMinor + finished.rows[1].netMinor);
  });

  it("refuses a future month, and deductions above pay", async () => {
    expect((await run("2030-01")).json.error.message).toMatch(/not started yet/);
    await call(addPayItem, OWNER, { name: "Loan", kind: "deduction", taxable: false, amountMinor: 900_000 }, { id: colleagueId });
    const reply = await run("2026-12");
    expect(reply.code).toBe("cannot_finalize");
    expect(reply.json.error.message).toContain("Colleague");
  });

  it("pays active employees only", async () => {
    await call(patchEmployee, HR, { status: "inactive" }, { id: colleagueId });
    expect((await run("2026-12")).json.alreadyFinalized).toBe(false);
    const { payslips } = (await call(runPayslips, PAYROLL, undefined, { period: "2026-12" })).json;
    expect(payslips.map((slip: { fullName: string }) => slip.fullName)).toEqual(["Worker"]);
  });

  it("lists this company's finished months, newest first, for the owner and payroll only", async () => {
    const { payRuns: runs } = (await call(pastRuns, PAYROLL)).json;
    expect(runs.map((past: { period: string }) => past.period)).toEqual(["2026-12", "2026-11"]);
    const { totals } = (await look("2026-11")).json;
    expect(runs[1]).toEqual({
      period: "2026-11", currency: "SZL", employeeCount: 2,
      grossMinor: totals.grossMinor, netMinor: totals.netMinor, employerCostMinor: totals.employerCostMinor,
    });
    expect((await call(pastRuns, HR)).code).toBe("not_allowed");
    expect((await call(pastRuns, EMPLOYEE)).code).toBe("not_allowed");
  });
});

describe("a company's own rates", () => {
  it("are used for later runs, and named in the preview", async () => {
    const { asOf, settings } = (await call(getRates, HR)).json;
    settings.employeeContribution.rate = 0.06;
    expect((await call(putRates, HR, { asOf, settings: serializePayrollSettings(settings) })).status).toBe(200);
    const after = (await look("2027-01")).json;
    expect(after.changedRates).toEqual(["employee ENPF rate"]);
    expect(after.rows[0].employeeContributionMinor).toBe(27_600); // 6% of the new E4,600 ceiling
  });
});

describe("reading payslips", () => {
  const params = () => ({ period: "2026-11", employeeId: workerId });

  it("lets employees read only their own, newest first", async () => {
    const { payslips } = (await call(ownPayslips, EMPLOYEE)).json;
    expect(payslips.map((slip: { period: string }) => slip.period)).toEqual(["2026-12", "2026-11"]);
    expect(payslips.every((slip: { employeeId: string }) => slip.employeeId === workerId)).toBe(true);
    expect((await call(runPayslips, EMPLOYEE, undefined, { period: "2026-11" })).code).toBe("not_allowed");
    expect((await call(onePayslip, EMPLOYEE, undefined, params())).code).toBe("not_allowed");
    expect((await call(ownPayslips, OWNER)).code).toBe("not_allowed");
  });

  it("refuses HR and hides other companies' payslips", async () => {
    expect((await call(runPayslips, HR, undefined, { period: "2026-11" })).code).toBe("not_allowed");
    expect((await call(onePayslip, HR, undefined, params())).code).toBe("not_allowed");
    expect((await call(onePayslip, "sibane-owner", undefined, params())).status).toBe(404);
    // Another test file may have run payroll for this other company.
    const others = (await call(runPayslips, "sibane-owner", undefined, { period: "2026-11" })).json.payslips;
    const ids = others.map((slip: { employeeId: string }) => slip.employeeId);
    expect(ids).not.toContain(workerId);
    expect(ids).not.toContain(colleagueId);
    expect((await call(runPayslips, "sibane-owner", undefined, { period: "2026-12" })).json.payslips).toEqual([]);
  });
});
