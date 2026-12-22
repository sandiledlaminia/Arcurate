// Opens the pool of database connections the app shares between requests.

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getConfig } from "../config";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema> & { $client: Pool };

export function createDatabase(databaseUrl: string, maxConnections = 5): Database {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: maxConnections,
    connectionTimeoutMillis: 15_000, // Neon may need a few seconds to wake up
    idleTimeoutMillis: 30_000,
  });
  // Without this, a connection dropped while idle would crash the server.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  return drizzle(pool, { schema });
}

// "next dev" reloads this file often. Keeping the pool on globalThis stops
// each reload from opening another set of connections.
const shared = globalThis as typeof globalThis & { arcurateDatabase?: Database };

export function getDatabase(): Database {
  shared.arcurateDatabase ??= createDatabase(getConfig().databaseUrl);
  return shared.arcurateDatabase;
}
