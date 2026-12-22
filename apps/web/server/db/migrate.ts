// Creates the app's database user if needed, then runs every new migration.

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { Client, escapeLiteral } from "pg";

export async function migrateDatabase(migrationUrl: string, appUrl: string): Promise<void> {
  const app = new URL(appUrl);
  if (app.username !== "arcurate_app" || !app.password) {
    throw new Error("DATABASE_URL must use the arcurate_app user and include its password.");
  }

  const client = new Client({ connectionString: migrationUrl });
  await client.connect();
  try {
    // Created with SQL on purpose. On Neon, users made in the console can
    // bypass row-level security, but users made with SQL cannot.
    const { rowCount } = await client.query("select 1 from pg_roles where rolname = 'arcurate_app'");
    if (!rowCount) {
      const password = escapeLiteral(decodeURIComponent(app.password));
      await client.query(`create role arcurate_app login password ${password}`);
    }
    await migrate(drizzle(client), {
      migrationsFolder: path.join(process.cwd(), "server/db/migrations"),
    });
  } finally {
    await client.end();
  }
}
