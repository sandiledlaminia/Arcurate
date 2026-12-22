// npm run db:seed
// Fills the local database and the local sign-in emulator with made-up data.
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getConfig } from "../../config";
import { createDatabase } from "../client";
import { KOPANO, SIBANE, seedCompanies } from "../seed-data";

const PASSWORD = "local-only-123";

async function main() {
  const config = getConfig();
  // For local and test, getConfig has already checked that the database, the
  // Firebase project and the sign-in emulator are all on this computer.
  if (config.appEnv !== "local" && config.appEnv !== "test") {
    throw new Error("The seed script only runs locally.");
  }

  const database = createDatabase(config.databaseUrl, 1);
  try {
    await seedCompanies(database);
  } finally {
    await database.$client.end();
  }

  const app = initializeApp({ projectId: config.firebaseProjectId }, "seed");
  try {
    const auth = getAuth(app);
    for (const user of [...SIBANE.users, ...KOPANO.users]) {
      try {
        await auth.createUser({ uid: user.uid, email: user.email, password: PASSWORD, emailVerified: true });
      } catch (error) {
        const code = error instanceof Error && "code" in error ? error.code : "";
        if (code !== "auth/uid-already-exists" && code !== "auth/email-already-exists") {
          throw new Error("Could not create the sign-in users. Is \"npm run emulators\" running?", { cause: error });
        }
      }
    }
  } finally {
    await deleteApp(app);
  }

  console.log(`Seeded two made-up companies. Every password is: ${PASSWORD}\n`);
  for (const company of [SIBANE, KOPANO]) {
    console.log(company.name);
    for (const user of company.users) console.log(`  ${user.email}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
