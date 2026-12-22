// Confirms that a Firebase ID token is genuine and says who it belongs to.

import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Problem } from "../../domain/errors";
import { getConfig } from "../config";

export type VerifiedUser = { uid: string; email: string; emailVerified: boolean };

const APP_NAME = "arcurate-api";

// Faults in the token itself. Anything else, such as Firebase being
// unreachable, is our problem and must not look like a bad sign-in.
const BAD_TOKEN_CODES = new Set([
  "auth/argument-error",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/invalid-id-token",
  "auth/user-disabled",
  "auth/user-not-found",
]);

function getAuthClient() {
  const app =
    getApps().find((existing) => existing.name === APP_NAME) ??
    initializeApp({ projectId: getConfig().firebaseProjectId }, APP_NAME);
  return getAuth(app);
}

// checkRevoked also asks Firebase whether the session was ended or the account
// disabled. It costs an extra network call, so it is used for writes only.
export async function verifyToken(token: string, checkRevoked: boolean): Promise<VerifiedUser> {
  try {
    const decoded = await getAuthClient().verifyIdToken(token, checkRevoked);
    return {
      uid: decoded.uid,
      email: decoded.email ?? "",
      emailVerified: decoded.email_verified === true,
    };
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "";
    if (BAD_TOKEN_CODES.has(code)) {
      throw new Problem("signed_out", "session_invalid", "Your session is invalid or expired. Sign in again.");
    }
    throw error;
  }
}
