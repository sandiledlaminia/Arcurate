// Row-level security is silently ignored for superusers and for users with
// BYPASSRLS. Users created in the Neon console are like that, so we check.

import { sql } from "drizzle-orm";
import type { Database } from "./client";

export async function assertSafeDatabaseUser(database: Database): Promise<void> {
  const { rows } = await database.execute<{ unsafe_role: boolean; owns_tables: boolean }>(sql`
    select
      exists (
        select 1 from pg_roles
        where (rolsuper or rolbypassrls) and pg_has_role(current_user, oid, 'member')
      ) as unsafe_role,
      exists (
        select 1 from pg_tables
        where schemaname = 'public' and pg_has_role(current_user, tableowner, 'member')
      ) as owns_tables`);
  if (rows[0]?.unsafe_role !== false || rows[0].owns_tables !== false) {
    throw new Error(
      "The database user could bypass row-level security. DATABASE_URL must use the arcurate_app user created by \"npm run db:migrate\"."
    );
  }
}
