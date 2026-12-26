// Turns Firebase's technical sign-in errors into plain English.

// Must match Authentication > Settings > Password policy in the live Firebase project.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_RULE =
  "At least 8 characters, with a capital letter, a small letter, a number and a symbol.";

const MESSAGES: Record<string, string> = {
  "auth/password-does-not-meet-requirements": `Choose a stronger password. ${PASSWORD_RULE}`,
  "auth/weak-password": `Choose a stronger password. ${PASSWORD_RULE}`,
  "auth/email-already-in-use": "This email already has a login. Sign in with its password instead.",
  "auth/invalid-email": "Check the email address. It does not look right.",
  "auth/invalid-credential": "The email or password is wrong.",
  "auth/invalid-login-credentials": "The email or password is wrong.",
  "auth/user-not-found": "The email or password is wrong.",
  "auth/wrong-password": "The email or password is wrong.",
  "auth/user-disabled": "This login has been switched off. Contact your company.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/expired-action-code": "This link is too old. Ask for a new one.",
  "auth/invalid-action-code": "This link was already used, or a newer one was sent. Ask for a new one.",
  "auth/network-request-failed": "Could not connect. Check your internet and try again.",
};

// Our own errors already read well, so they pass through unchanged.
export function signInMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const code = "code" in error ? String(error.code) : "";
  if (!code.startsWith("auth/")) return error.message || fallback;
  return MESSAGES[code] ?? fallback;
}
