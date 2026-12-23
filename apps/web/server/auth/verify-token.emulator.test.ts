// Checks real sign-in tokens against the Firebase Auth emulator.
// Run with "npm run test:emulators".

import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { verifyToken } from "./verify-token";

const host = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "";
const enabled = /^(localhost|127\.0\.0\.1):\d+$/.test(host);
const projectId = "demo-attendance"; // the project "npm run test:emulators" starts

describe.skipIf(!enabled)("verifyToken with the Auth emulator", () => {
  const admin = initializeApp({ projectId }, "verify-token-test");
  const auth = getAuth(admin);

  beforeAll(async () => {
    vi.stubEnv("APP_ENV", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://arcurate_app:unused@127.0.0.1:5432/unused");
    vi.stubEnv("FIREBASE_PROJECT_ID", projectId);
    // Required settings that this test never uses.
    vi.stubEnv("STORAGE_ENDPOINT", "http://127.0.0.1:8333");
    vi.stubEnv("STORAGE_BUCKET", "unused");
    vi.stubEnv("STORAGE_ACCESS_KEY_ID", "unused");
    vi.stubEnv("STORAGE_SECRET_ACCESS_KEY", "unused");
    await auth.createUser({ uid: "token-user", email: "token@example.test", password: "password123", emailVerified: true });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await deleteApp(admin);
  });

  async function signIn() {
    const response = await fetch(
      `http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "token@example.test", password: "password123", returnSecureToken: true }),
      }
    );
    return ((await response.json()) as { idToken: string }).idToken;
  }

  it("accepts a genuine token", async () => {
    expect(await verifyToken(await signIn(), true)).toEqual({
      uid: "token-user", email: "token@example.test", emailVerified: true,
    });
  });

  it("refuses nonsense", async () => {
    await expect(verifyToken("not-a-token", false)).rejects.toMatchObject({ kind: "signed_out" });
  });

  it("refuses a disabled user", async () => {
    const token = await signIn();
    await auth.updateUser("token-user", { disabled: true });
    await expect(verifyToken(token, true)).rejects.toMatchObject({ kind: "signed_out" });
  });
});
