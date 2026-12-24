// Reads the server's settings and refuses to continue if any are missing or
// unsafe. There are no fallbacks: a missing setting must never mean "use live".

import { z } from "zod";

const LIVE_FIREBASE_PROJECT = "ebox-d9faa";
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

// Any storage that speaks S3, such as Cloudflare R2.
export const storageSettings = z.object({
  STORAGE_ENDPOINT: z.url({ protocol: /^https?$/ }),
  STORAGE_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  STORAGE_ACCESS_KEY_ID: z.string().min(1),
  STORAGE_SECRET_ACCESS_KEY: z.string().min(1),
});

const settings = storageSettings.extend({
  APP_ENV: z.enum(["local", "test", "demo", "live"]),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  FIREBASE_PROJECT_ID: z.string().min(1),
  // The app's own address, used for links in emails.
  APP_URL: z.url({ protocol: /^https?$/ }).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().regex(/^[^<>\r\n]*<?[^\s@<>]+@[^\s@<>]+>?$/).optional(),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().optional(),
  // Only for the old /api/attendance route. Remove both with Firestore in phase 8.
  FIRESTORE_EMULATOR_HOST: z.string().optional(),
  GOOGLE_CLOUD_PROJECT: z.string().optional(),
});

export type ServerConfig = {
  appEnv: "local" | "test" | "demo" | "live";
  databaseUrl: string;
  firebaseProjectId: string;
  storage: StorageConfig;
  appUrl: string;
  email: EmailConfig | null; // null only shows emails in the terminal
};

export type EmailConfig = { apiKey: string; from: string };

export type StorageConfig = {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export function toStorageConfig(value: z.infer<typeof storageSettings>): StorageConfig {
  return {
    endpoint: value.STORAGE_ENDPOINT.replace(/\/$/, ""),
    bucket: value.STORAGE_BUCKET,
    accessKeyId: value.STORAGE_ACCESS_KEY_ID,
    secretAccessKey: value.STORAGE_SECRET_ACCESS_KEY,
  };
}

export function readConfig(env: Record<string, string | undefined>): ServerConfig {
  const parsed = settings.safeParse(env);
  if (!parsed.success) {
    // Names only. The values may be secrets.
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(
      `Missing or invalid settings: ${names.join(", ")}. Copy .env.example to .env.local and fill them in.`
    );
  }

  const value = parsed.data;
  const database = new URL(value.DATABASE_URL);
  const storage = new URL(value.STORAGE_ENDPOINT);
  const onThisComputer = value.APP_ENV === "local" || value.APP_ENV === "test";
  const problems: string[] = [];

  if (database.username !== "arcurate_app") {
    problems.push("DATABASE_URL must use the arcurate_app user, which cannot bypass row-level security.");
  }
  if (onThisComputer) {
    if (!LOCAL_HOSTS.includes(database.hostname)) {
      problems.push(`DATABASE_URL must point to this computer when APP_ENV is ${value.APP_ENV}.`);
    }
    if (!LOCAL_HOSTS.includes(storage.hostname)) {
      problems.push(`STORAGE_ENDPOINT must point to this computer when APP_ENV is ${value.APP_ENV}.`);
    }
    if (value.RESEND_API_KEY) {
      problems.push(`RESEND_API_KEY must not be set when APP_ENV is ${value.APP_ENV}, so tests never email real people.`);
    }
    if (!value.FIREBASE_PROJECT_ID.startsWith("demo-")) {
      problems.push(`FIREBASE_PROJECT_ID must start with "demo-" when APP_ENV is ${value.APP_ENV}.`);
    }
    for (const name of ["FIREBASE_AUTH_EMULATOR_HOST", "FIRESTORE_EMULATOR_HOST"] as const) {
      if (!LOCAL_HOSTS.includes(value[name]?.split(":")[0] ?? "")) {
        problems.push(`${name} must point to this computer when APP_ENV is ${value.APP_ENV}.`);
      }
    }
    if (value.GOOGLE_CLOUD_PROJECT && !value.GOOGLE_CLOUD_PROJECT.startsWith("demo-")) {
      problems.push(`GOOGLE_CLOUD_PROJECT must start with "demo-" when APP_ENV is ${value.APP_ENV}.`);
    }
  } else {
    // Encrypts the connection and checks that it really is our database.
    if (database.searchParams.get("sslmode") !== "verify-full") {
      problems.push(`DATABASE_URL must end with ?sslmode=verify-full when APP_ENV is ${value.APP_ENV}.`);
    }
    if (storage.protocol !== "https:") {
      problems.push(`STORAGE_ENDPOINT must start with https:// when APP_ENV is ${value.APP_ENV}.`);
    }
    for (const name of ["APP_URL", "RESEND_API_KEY", "EMAIL_FROM"] as const) {
      if (!value[name]) problems.push(`${name} must be set when APP_ENV is ${value.APP_ENV}.`);
    }
    if (value.APP_URL && !value.APP_URL.startsWith("https://")) {
      problems.push(`APP_URL must start with https:// when APP_ENV is ${value.APP_ENV}.`);
    }
    // With this set, Firebase accepts unsigned tokens: anyone could sign in as anyone.
    if (value.FIREBASE_AUTH_EMULATOR_HOST) {
      problems.push(`FIREBASE_AUTH_EMULATOR_HOST must not be set when APP_ENV is ${value.APP_ENV}.`);
    }
    if (value.FIRESTORE_EMULATOR_HOST) {
      problems.push(`FIRESTORE_EMULATOR_HOST must not be set when APP_ENV is ${value.APP_ENV}.`);
    }
    if (value.FIREBASE_PROJECT_ID.startsWith("demo-")) {
      problems.push(`FIREBASE_PROJECT_ID must be a real project when APP_ENV is ${value.APP_ENV}.`);
    }
  }
  if (value.APP_ENV === "demo" && value.FIREBASE_PROJECT_ID === LIVE_FIREBASE_PROJECT) {
    problems.push("The demo must not use the live Firebase project.");
  }
  if (problems.length > 0) throw new Error(`Unsafe settings:\n- ${problems.join("\n- ")}`);

  return {
    appEnv: value.APP_ENV,
    databaseUrl: value.DATABASE_URL,
    firebaseProjectId: value.FIREBASE_PROJECT_ID,
    storage: toStorageConfig(value),
    appUrl: new URL(value.APP_URL ?? "http://localhost:3000").origin, // hosted apps must set it, see above
    email: value.RESEND_API_KEY && value.EMAIL_FROM
      ? { apiKey: value.RESEND_API_KEY, from: value.EMAIL_FROM }
      : null,
  };
}

let cached: ServerConfig | undefined;

export function getConfig(): ServerConfig {
  cached ??= readConfig(process.env);
  return cached;
}
