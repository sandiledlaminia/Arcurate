// npm run db:migrate
import { migrateDatabase } from "../migrate";

async function main() {
  const { MIGRATION_DATABASE_URL, DATABASE_URL } = process.env;
  if (!MIGRATION_DATABASE_URL || !DATABASE_URL) {
    throw new Error("Set MIGRATION_DATABASE_URL and DATABASE_URL. See .env.example.");
  }
  const target = new URL(MIGRATION_DATABASE_URL);
  console.log(`Migrating ${target.pathname.slice(1)} on ${target.hostname}...`);
  await migrateDatabase(MIGRATION_DATABASE_URL, DATABASE_URL);
  console.log("Done. The database is up to date.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
