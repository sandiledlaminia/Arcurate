// Tests that a training company can practise payroll on the live app while real
// companies still wait for verified rates. A "token" is "uid|email".

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { POST as createCompany } from "../app/api/v1/companies/route";
import { POST as setUpCompany } from "../app/api/v1/company/setup/route";
import { POST as createEmployee } from "../app/api/v1/employees/route";
import { GET as getMe } from "../app/api/v1/me/route";
import { GET as listPayslips } from "../app/api/v1/pay-runs/[period]/payslips/route";
import { POST as finalise } from "../app/api/v1/pay-runs/route";
import { GET as preview } from "../app/api/v1/payroll/preview/[period]/route";
import { getDatabase } from "../server/db/client";
import { companies } from "../server/db/schema";
import { markAsTraining } from "../server/db/training";
import { enterCompany, inUserTransaction } from "../server/db/transaction";
import { TEST_OWNER_URL } from "./db-setup";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("../server/auth/verify-token", () => ({ verifyToken }));
verifyToken.mockImplementation(async (token: string) => {
  const [uid, email = ""] = token.split("|");
  return { uid, email, emailVerified: true };
});

// Behave like the live app, where draft rates are refused.
vi.mock("../server/config", async (importOriginal) => {
  const original = await importOriginal<typeof import("../server/config")>();
  return { ...original, getConfig: () => ({ ...original.getConfig(), appEnv: "live" }) };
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

const TRAINER = "training-owner|owner@training.example.test";
const CLIENT = "client-owner|owner@client.example.test";
const period = "2026-12";
let trainingId: string;
let clientId: string;

async function finaliseMonth(token: string) {
  const { fingerprint } = (await call(preview, token, undefined, { period })).json;
  return call(finalise, token, { period, fingerprint, confirmed: true });
}

beforeAll(async () => {
  const open = async (token: string, name: string) => {
    const { companyId } = (await call(createCompany, token, { name })).json;
    await call(setUpCompany, token, { color: "blue", corners: "square", countryCode: "SZ" });
    await call(createEmployee, token, {
      fullName: "Made-up Person", email: "person@training.example.test", idNumber: "FAKE-1", jobTitle: "Clerk",
      startDate: "2026-01-05", basicSalaryMinor: 500_000,
    });
    return companyId as string;
  };
  trainingId = await open(TRAINER, "Arcurate Training");
  clientId = await open(CLIENT, "Real Client");
  expect(await markAsTraining(TEST_OWNER_URL, trainingId)).toBe("Arcurate Training");
});

it("lets only the training company finalise with draft rates", async () => {
  expect((await finaliseMonth(CLIENT)).json.error.message).toMatch(/must verify/);
  expect((await finaliseMonth(TRAINER)).json).toEqual({ period, alreadyFinalized: false });
  const { payslips } = (await call(listPayslips, TRAINER, undefined, { period })).json;
  expect(payslips[0].ratesLabel).toBe("TRAINING-ESTIMATE-PAYROLL");
});

it("tells the screens which company is for training", async () => {
  expect((await call(getMe, TRAINER)).json.company.isTraining).toBe(true);
  expect((await call(getMe, CLIENT)).json.company.isTraining).toBe(false);
});

it("cannot be switched on by the app itself", async () => {
  const attempt = inUserTransaction("client-owner", async (tx) => {
    await enterCompany(tx, clientId);
    await tx.update(companies).set({ isTraining: true }).where(eq(companies.id, clientId));
  });
  await expect(attempt).rejects.toMatchObject({ cause: { message: expect.stringContaining("permission denied") } });
});

it("refuses an unknown company, and one with real payroll", async () => {
  await expect(markAsTraining(TEST_OWNER_URL, "00000000-0000-4000-8000-000000000000")).rejects.toThrow("No company");
  const { SIBANE } = await import("../server/db/seed-data");
  const { payRuns } = await import("../server/db/schema");
  await inUserTransaction("sibane-owner", async (tx) => {
    await enterCompany(tx, SIBANE.id);
    await tx.insert(payRuns).values({
      companyId: SIBANE.id, period: "2020-01", countryCode: "SZ", currency: "SZL", packId: "test",
      packStatus: "draft", ratesLabel: "TEST", calculationSettings: {}, employeeCount: 1, totalGrossMinor: 0,
      totalPayeMinor: 0, totalEmployeeContributionMinor: 0, totalNetMinor: 0, totalEmployerCostMinor: 0,
      createdBy: "sibane-owner",
    });
  });
  await expect(markAsTraining(TEST_OWNER_URL, SIBANE.id)).rejects.toThrow("already finalised");
});
