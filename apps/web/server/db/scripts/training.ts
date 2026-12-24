// npm run company:training -- <company ID>
import { z } from "zod";
import { markAsTraining } from "../training";

async function main() {
  const companyId = z.uuid().safeParse(process.argv[2]);
  if (!companyId.success) {
    throw new Error("Add the company ID: npm run company:training -- <company ID>. It is in Settings > Company profile.");
  }
  const { MIGRATION_DATABASE_URL } = process.env;
  if (!MIGRATION_DATABASE_URL) throw new Error("Set MIGRATION_DATABASE_URL. See .env.example.");
  const name = await markAsTraining(MIGRATION_DATABASE_URL, companyId.data);
  console.log(`"${name}" on ${new URL(MIGRATION_DATABASE_URL).hostname} is now a training company.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
