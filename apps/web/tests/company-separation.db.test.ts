// Proves that one company cannot read or change another's data, even when a
// query forgets to filter by company.

import { getTableColumns, getTableName, eq, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { afterAll, describe, expect, it } from "vitest";
import { createDatabase, getDatabase } from "../server/db/client";
import * as schema from "../server/db/schema";
import { KOPANO, SIBANE } from "../server/db/seed-data";
import { enterCompany, inUserTransaction, type Transaction } from "../server/db/transaction";

const database = getDatabase();
afterAll(() => database.$client.end());

const {
  attendanceRecords, companies, employees, employmentTerms, files, leaveRequests,
  memberships, payItems, payRuns, payslips, timesheets,
} = schema;

function asSibane<T>(work: (tx: Transaction) => Promise<T>) {
  return inUserTransaction("sibane-owner", async (tx) => {
    await enterCompany(tx, SIBANE.id);
    return work(tx);
  });
}

// Drizzle wraps database errors, so look at the original one.
async function databaseError(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    return cause instanceof Error ? cause.message : String(error);
  }
  return "no error";
}

const seededTables: PgTable[] = [
  employees, memberships, employmentTerms, payItems, schema.appearanceSettings,
  schema.calendarSettings, schema.attendanceSettings, schema.attendanceTags,
  schema.calendarEvents, leaveRequests, timesheets,
];

describe("reading without a company filter", () => {
  it.each(seededTables.map((table) => [getTableName(table), table] as const))(
    "%s returns only the current company's rows",
    async (_name, table) => {
      const found = await asSibane((tx) => tx.select({ companyId: getTableColumns(table).companyId }).from(table));
      expect(found.length).toBeGreaterThan(0);
      expect(found.every((row) => row.companyId === SIBANE.id)).toBe(true);
    }
  );

  it.each(seededTables.map((table) => [getTableName(table), table] as const))(
    "%s returns nothing when no company is set",
    async (_name, table) => {
      expect(await database.select().from(table)).toEqual([]);
    }
  );

  it("shows only the current company", async () => {
    expect((await asSibane((tx) => tx.select().from(companies))).map((c) => c.id)).toEqual([SIBANE.id]);
    expect(await database.select().from(companies)).toEqual([]);
  });

  it("finds nothing when asked for another company's record by ID", async () => {
    const found = await asSibane((tx) => tx.select().from(employees).where(eq(employees.id, KOPANO.people[0].id)));
    expect(found).toEqual([]);
  });
});

describe("a user's own membership", () => {
  it("is the only one visible before the company is known", async () => {
    const found = await inUserTransaction("kopano-hr", (tx) => tx.select().from(memberships));
    expect(found.map((row) => row.firebaseUid)).toEqual(["kopano-hr"]);
  });

  it("can never be raised to owner, and an employee can never lose their portal", async () => {
    const change = (uid: string, values: Partial<typeof memberships.$inferInsert>) =>
      databaseError(asSibane((tx) => tx.update(memberships).set(values).where(eq(memberships.firebaseUid, uid))));
    expect(await change("sibane-hr", { role: "owner" })).toContain("nobody can be made owner");
    expect(await change("sibane-owner", { status: "removed" })).toContain("The owner cannot be changed");
    expect(await change("sibane-owner", { role: "hr" })).toContain("The owner cannot be changed");
    expect(await change("sibane-employee", { status: "removed" })).toContain("keeps their portal");
    expect(await change("sibane-hr", { email: "someone@else.example.test" })).toContain("permission denied");
  });
});

describe("writing to another company", () => {
  it("updates no rows", async () => {
    const changed = await asSibane((tx) =>
      tx.update(employees).set({ fullName: "Changed" }).where(eq(employees.id, KOPANO.people[0].id)).returning());
    expect(changed).toEqual([]);
    const changedCompanies = await asSibane((tx) =>
      tx.update(companies).set({ name: "Changed" }).where(eq(companies.id, KOPANO.id)).returning());
    expect(changedCompanies).toEqual([]);
  });

  it("refuses an insert that names another company", async () => {
    const insert = asSibane((tx) => tx.insert(employees).values({
      companyId: KOPANO.id, fullName: "Intruder", idNumber: "FAKE", startDate: "2026-01-01",
    }));
    expect(await databaseError(insert)).toContain("row-level security");
  });

  it("refuses to move a row to another company", async () => {
    const move = asSibane((tx) => tx.execute(sql`update employees set company_id = ${KOPANO.id}`));
    expect(await databaseError(move)).toContain("permission denied");
  });

  it("refuses a row that points at another company's employee", async () => {
    const forged = asSibane((tx) => tx.insert(timesheets).values({
      companyId: SIBANE.id, employeeId: KOPANO.people[0].id, day: "2026-12-02", hours: 1, updatedBy: "sibane-owner",
    }));
    expect(await databaseError(forged)).toContain("foreign key");
  });

  it("refuses a photo that belongs to another company", async () => {
    const fileId = "20000000-0000-4000-8000-0000000000ff";
    await inUserTransaction("kopano-owner", async (tx) => {
      await enterCompany(tx, KOPANO.id);
      await tx.insert(files).values({
        id: fileId, companyId: KOPANO.id, purpose: "profile_photo", employeeId: KOPANO.people[0].id,
        objectKey: "test/photo", originalName: "photo.png", contentType: "image/png", sizeBytes: 10, uploadedBy: "kopano-owner",
      });
    });
    const forged = asSibane((tx) =>
      tx.update(employees).set({ photoFileId: fileId }).where(eq(employees.id, SIBANE.people[0].id)));
    expect(await databaseError(forged)).toContain("foreign key");
  });
});

describe("shared connections", () => {
  // One connection, so each step is certain to reuse it.
  it("never carry a company over to the next request", async () => {
    const single = createDatabase(process.env.DATABASE_URL!, 1);
    try {
      const during = await inUserTransaction("sibane-owner", async (tx) => {
        await enterCompany(tx, SIBANE.id);
        return tx.select().from(employees);
      }, single);
      expect(during).toHaveLength(SIBANE.people.length);
      expect(await single.select().from(employees)).toEqual([]);

      // The same must hold after a request that failed halfway.
      await expect(inUserTransaction("sibane-owner", async (tx) => {
        await enterCompany(tx, SIBANE.id);
        throw new Error("stop");
      }, single)).rejects.toThrow("stop");
      expect(await single.select().from(employees)).toEqual([]);
      expect(await single.select().from(memberships)).toEqual([]);
    } finally {
      await single.$client.end();
    }
  });
});

describe("finding an employee by verified email during activation", () => {
  async function findByEmail(email: string) {
    return inUserTransaction("new-user", async (tx) => {
      await tx.execute(sql`select set_config('app.activation_email', ${email}, true)`);
      return tx.select({ id: employees.id }).from(employees);
    });
  }

  it("finds only the active employee with that email", async () => {
    expect(await findByEmail("Employee@Kopano.example.test")).toEqual([{ id: KOPANO.people[0].id }]);
    expect(await findByEmail(KOPANO.people[1].email)).toEqual([]); // inactive
    expect(await findByEmail("")).toEqual([]);
  });
});

describe("finalised payroll", () => {
  const runId = "10000000-0000-4000-8000-0000000000aa";
  const run = {
    id: runId, companyId: SIBANE.id, period: "2026-11", countryCode: "SZ", currency: "SZL",
    packId: "test", packStatus: "draft" as const, ratesLabel: "TEST", calculationSettings: {},
    employeeCount: 1, totalGrossMinor: 100, totalPayeMinor: 0, totalEmployeeContributionMinor: 0,
    totalNetMinor: 100, totalEmployerCostMinor: 100, createdBy: "sibane-owner",
  };
  const payslip = (employeeId: string) => ({
    companyId: SIBANE.id, payRunId: runId, employeeId, period: "2026-11", currency: "SZL",
    fullName: "Nomsa Example", jobTitle: "Shop manager", basicMinor: 100, extraTaxableEarningsMinor: 0,
    extraNonTaxableEarningsMinor: 0, grossMinor: 100, taxableMinor: 100, payeMinor: 0,
    employeeContributionMinor: 0, employerContributionMinor: 0, otherDeductionsMinor: 0,
    netMinor: 100, employerCostMinor: 100, lines: [], ratesLabel: "TEST",
  });

  it("can be saved once, then never changed, extended or deleted", async () => {
    await asSibane(async (tx) => {
      await tx.insert(payRuns).values(run);
      await tx.insert(payslips).values(payslip(SIBANE.people[0].id));
    });

    // A second run for the same month
    expect(await databaseError(asSibane((tx) =>
      tx.insert(payRuns).values({ ...run, id: "10000000-0000-4000-8000-0000000000ab" })
    ))).toContain("pay_runs_period_key");
    // An extra payslip added later
    expect(await databaseError(asSibane((tx) =>
      tx.insert(payslips).values(payslip(SIBANE.people[2].id))
    ))).toContain("together with their pay run");
    // Changes by the app's user
    expect(await databaseError(asSibane((tx) => tx.update(payRuns).set({ totalNetMinor: 1 })))).toContain("permission denied");
    expect(await databaseError(asSibane((tx) => tx.update(payslips).set({ netMinor: 1 })))).toContain("permission denied");
    expect(await databaseError(asSibane((tx) => tx.delete(payRuns)))).toContain("permission denied");
    expect(await databaseError(asSibane((tx) => tx.delete(payslips)))).toContain("permission denied");
  });

  it("cannot be changed by the tables' owner either", async () => {
    const { TEST_OWNER_URL } = await import("./db-setup");
    const owner = createDatabase(TEST_OWNER_URL, 1);
    const asOwner = (work: (tx: Transaction) => Promise<unknown>) =>
      inUserTransaction("owner", async (tx) => {
        await enterCompany(tx, SIBANE.id);
        await work(tx);
      }, owner);
    try {
      for (const statement of [
        sql`update pay_runs set total_net_minor = 1`,
        sql`delete from payslips`,
        sql`update payslips set net_minor = 1`,
        sql`truncate payslips`,
        sql`truncate pay_runs cascade`,
      ]) {
        expect(await databaseError(asOwner((tx) => tx.execute(statement)))).toContain("cannot be changed or deleted");
      }
    } finally {
      await owner.$client.end();
    }
  });
});

it("allows one attendance record per employee per day", async () => {
  const record = {
    companyId: SIBANE.id, employeeId: SIBANE.people[0].id, employeeName: "Nomsa Example",
    firebaseUid: "sibane-employee", day: "2026-12-03", checkInAt: new Date(), checkInRequestId: "a",
  };
  await asSibane((tx) => tx.insert(attendanceRecords).values(record));
  expect(await databaseError(asSibane((tx) => tx.insert(attendanceRecords).values(record))))
    .toContain("attendance_records_day_key");
});
