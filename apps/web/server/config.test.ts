import { describe, expect, it } from "vitest";
import { readConfig } from "./config";

const storage = {
  STORAGE_ENDPOINT: "http://127.0.0.1:8333",
  STORAGE_BUCKET: "arcurate",
  STORAGE_ACCESS_KEY_ID: "key",
  STORAGE_SECRET_ACCESS_KEY: "secret-key",
};
const local = {
  ...storage,
  APP_ENV: "local",
  DATABASE_URL: "postgresql://arcurate_app:secret-password@127.0.0.1:5432/arcurate",
  FIREBASE_PROJECT_ID: "demo-arcurate",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
};
const hosted = {
  ...storage,
  STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
  APP_ENV: "demo",
  DATABASE_URL: "postgresql://arcurate_app:secret-password@db.example.test/arcurate?sslmode=verify-full",
  FIREBASE_PROJECT_ID: "a-separate-demo",
  APP_URL: "https://portal.example.test/",
  RESEND_API_KEY: "email-key",
  EMAIL_FROM: "Arcurate <no-reply@example.test>",
};

describe("server settings", () => {
  it("accepts safe local, demo and live settings", () => {
    expect(readConfig(local).appEnv).toBe("local");
    expect(readConfig(hosted).appEnv).toBe("demo");
    expect(readConfig({ ...hosted, APP_ENV: "live" }).appEnv).toBe("live");
  });

  it("sends real email only when hosted", () => {
    expect(readConfig(local)).toMatchObject({ appUrl: "http://localhost:3000", email: null });
    expect(readConfig(hosted)).toMatchObject({
      appUrl: "https://portal.example.test",
      email: { apiKey: "email-key", from: "Arcurate <no-reply@example.test>" },
    });
  });

  it.each(["APP_ENV", "DATABASE_URL", "FIREBASE_PROJECT_ID", "STORAGE_ENDPOINT", "STORAGE_SECRET_ACCESS_KEY"])("refuses to start without %s", (name) => {
    expect(() => readConfig({ ...local, [name]: undefined })).toThrow(name);
  });

  it.each([
    ["the emulator setting outside local work", { ...hosted, FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" }, "must not be set"],
    ["a remote database in local work", { ...local, DATABASE_URL: hosted.DATABASE_URL }, "this computer"],
    ["remote storage in local work", { ...local, STORAGE_ENDPOINT: hosted.STORAGE_ENDPOINT }, "STORAGE_ENDPOINT"],
    ["unencrypted storage in the demo", { ...hosted, STORAGE_ENDPOINT: "http://storage.example.test" }, "https://"],
    ["a hosted database without a checked connection", { ...hosted, DATABASE_URL: "postgresql://arcurate_app:x@db.example.test/arcurate?sslmode=require" }, "verify-full"],
    ["real email in local work", { ...local, RESEND_API_KEY: "email-key" }, "RESEND_API_KEY"],
    ["a hosted app without email", { ...hosted, RESEND_API_KEY: undefined }, "RESEND_API_KEY"],
    ["a hosted app without its address", { ...hosted, APP_URL: undefined }, "APP_URL"],
    ["a hosted app without encryption", { ...hosted, APP_URL: "http://portal.example.test" }, "https://"],
    ["a real Firebase project in local work", { ...local, FIREBASE_PROJECT_ID: "ebox-d9faa" }, "demo-"],
    ["local work without the emulator", { ...local, FIREBASE_AUTH_EMULATOR_HOST: undefined }, "FIREBASE_AUTH_EMULATOR_HOST"],
    ["local work without the Firestore emulator", { ...local, FIRESTORE_EMULATOR_HOST: undefined }, "FIRESTORE_EMULATOR_HOST"],
    ["a real Google project in local work", { ...local, GOOGLE_CLOUD_PROJECT: "ebox-d9faa" }, "GOOGLE_CLOUD_PROJECT"],
    ["the live project in the demo", { ...hosted, FIREBASE_PROJECT_ID: "ebox-d9faa" }, "live Firebase project"],
    ["a different database user", { ...local, DATABASE_URL: "postgresql://postgres:x@127.0.0.1/arcurate" }, "arcurate_app"],
  ])("refuses %s", (_case, env, message) => {
    expect(() => readConfig(env)).toThrow(message);
  });

  it("never puts the database password in an error", () => {
    try {
      readConfig({ ...hosted, APP_ENV: "local" });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain("secret-password");
    }
  });
});
