// The only way application code should reach the database.
//
// Row-level security reads two settings: who the user is, and which company
// they are working in. Both are set with "true" as the last argument, meaning
// they vanish when the transaction ends. The next request to borrow the same
// connection can therefore never inherit them.

import { sql } from "drizzle-orm";
import { getDatabase, type Database } from "./client";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export function inUserTransaction<T>(
  uid: string,
  work: (tx: Transaction) => Promise<T>,
  database: Database = getDatabase()
): Promise<T> {
  return database.transaction(async (tx) => {
    await tx.execute(sql`select
      set_config('app.user_uid', ${uid}, true),
      set_config('app.company_id', '', true),
      set_config('statement_timeout', '10000', true)`);
    return work(tx);
  });
}

// Call this only with a company ID read from the database or created by the
// server. Never pass one that came from the client.
export async function enterCompany(tx: Transaction, companyId: string): Promise<void> {
  await tx.execute(sql`select set_config('app.company_id', ${companyId}, true)`);
}
