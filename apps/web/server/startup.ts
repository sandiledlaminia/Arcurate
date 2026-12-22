import { getConfig } from "./config";
import { assertSafeDatabaseUser } from "./db/check-user";
import { getDatabase } from "./db/client";

export async function checkBeforeStart(): Promise<void> {
  try {
    getConfig();
    await assertSafeDatabaseUser(getDatabase());
  } catch (error) {
    console.error("\nArcurate did not start.\n");
    console.error(error instanceof Error ? error.message || error : error);
    process.exit(1);
  }
}
