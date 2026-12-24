import { getConfig } from "./config";
import { assertSafeDatabaseUser } from "./db/check-user";
import { getDatabase } from "./db/client";

export async function checkBeforeStart(): Promise<void> {
  try {
    getConfig();
    await assertSafeDatabaseUser(getDatabase());
  } catch (error) {
    console.error("\nArcurate did not start.\n");
    // A database error wraps the real reason, such as a wrong password.
    const reason = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    console.error(reason instanceof Error ? reason.message || reason : reason);
    process.exit(1);
  }
}
