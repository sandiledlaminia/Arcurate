// Checks every table for the protections it must have. A new table that
// forgets one of them fails here.

import { afterAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { assertSafeDatabaseUser } from "../server/db/check-user";
import { createDatabase, getDatabase } from "../server/db/client";
import { TEST_OWNER_URL } from "./db-setup";

const database = getDatabase();
afterAll(() => database.$client.end());

async function rows<T extends object>(query: string): Promise<T[]> {
  return (await database.$client.query(query)).rows as T[];
}

describe("every table", () => {
  it("has row-level security, forced, with a policy", async () => {
    const tables = await rows<{ name: string; enabled: boolean; forced: boolean; policies: number }>(`
      select relname as name, relrowsecurity as enabled, relforcerowsecurity as forced,
        (select count(*)::int from pg_policy where polrelid = c.oid and polname = 'company_isolation') as policies
      from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`);
    expect(tables).toHaveLength(23);
    expect(tables.filter((t) => !t.enabled || !t.forced || t.policies !== 1)).toEqual([]);
  });

  it("has a required company_id, except companies itself", async () => {
    const missing = await rows<{ name: string }>(`
      select relname as name from pg_class c
      where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
        and not exists (select 1 from pg_attribute where attrelid = c.oid and attname = 'company_id' and attnotnull)`);
    expect(missing).toEqual([{ name: "companies" }]);
  });

  it("includes the company in every foreign key between company tables", async () => {
    const unsafe = await rows(`
      select conname from pg_constraint
      where contype = 'f' and connamespace = 'public'::regnamespace
        and confrelid <> 'companies'::regclass
        and not exists (
          select 1 from pg_attribute
          where attrelid = confrelid and attnum = confkey[1] and attname = 'company_id')`);
    expect(unsafe).toEqual([]);
  });

  it("stores money as whole numbers", async () => {
    const wrong = await rows(`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and column_name like '%\\_minor' and data_type <> 'bigint'`);
    expect(wrong).toEqual([]);
  });
});

describe("the app's database user", () => {
  it("passes the start-up safety check", async () => {
    await expect(assertSafeDatabaseUser(database)).resolves.toBeUndefined();
  });

  it("fails the start-up check if it owns the tables", async () => {
    const owner = createDatabase(TEST_OWNER_URL, 1);
    await expect(assertSafeDatabaseUser(owner)).rejects.toThrow("bypass row-level security");
    await owner.$client.end();
  });

  it("cannot delete from any table", async () => {
    const deletable = await rows(`
      select relname from pg_class
      where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
        and has_table_privilege(current_user, oid, 'delete, truncate')`);
    expect(deletable).toEqual([]);
  });

  it("cannot update add-only tables", async () => {
    const updatable = await rows<{ name: string }>(`
      select relname as name from pg_class
      where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
        and has_any_column_privilege(current_user, oid, 'update')`);
    const names = updatable.map((row) => row.name);
    expect(names).toContain("employees"); // proves the query itself works
    for (const table of [
      "pay_runs", "payslips", "employment_terms", "payroll_assumptions",
      "calendar_events", "attendance_requests", "sent_emails",
    ]) {
      expect(names).not.toContain(table);
    }
  });
});

it("applies row-level security to the tables' owner too", async () => {
  const owner = new Client({ connectionString: TEST_OWNER_URL });
  await owner.connect();
  const { rowCount } = await owner.query("select 1 from employees");
  await owner.end();
  expect(rowCount).toBe(0);
});
