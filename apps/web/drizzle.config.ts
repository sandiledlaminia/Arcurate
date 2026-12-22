import { defineConfig } from "drizzle-kit";

// Used by "npm run db:generate", which compares schema.ts with the last
// migration and writes the difference. It does not connect to a database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./server/db/schema.ts",
  out: "./server/db/migrations",
});
