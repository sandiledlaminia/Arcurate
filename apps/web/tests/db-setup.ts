// Empties the test database, then builds it again from the real migrations
// and fills it with the seed data. The local "arcurate" database is untouched.

import { Client } from "pg";
import { createDatabase } from "../server/db/client";
import { migrateDatabase } from "../server/db/migrate";
import { seedCompanies } from "../server/db/seed-data";

export const TEST_OWNER_URL = "postgresql://arcurate_owner:local_owner_only@127.0.0.1:5432/arcurate_test";
const TEST_APP_URL = "postgresql://arcurate_app:local_app_only@127.0.0.1:5432/arcurate_test";

export default async function setup() {
  const owner = new Client({ connectionString: TEST_OWNER_URL });
  try {
    await owner.connect();
  } catch (error) {
    throw new Error("These tests need the local database. Run \"npm run db:up\" first.", { cause: error });
  }
  await owner.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
  await owner.end();

  await migrateDatabase(TEST_OWNER_URL, TEST_APP_URL);
  const database = createDatabase(TEST_APP_URL, 1);
  await seedCompanies(database);
  await database.$client.end();
}
