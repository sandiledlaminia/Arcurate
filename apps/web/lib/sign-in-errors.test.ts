import { FirebaseError } from "firebase/app";
import { expect, it } from "vitest";
import { signInMessage } from "./sign-in-errors";

it("explains a weak password without technical words", () => {
  const error = new FirebaseError("auth/password-does-not-meet-requirements", "Firebase: Missing password requirements");
  expect(signInMessage(error, "Failed.")).toContain("At least 8 characters");
  expect(signInMessage(error, "Failed.")).not.toContain("Firebase");
});

it("hides Firebase errors it does not know, and keeps our own", () => {
  expect(signInMessage(new FirebaseError("auth/internal-error", "Firebase: Error"), "Failed.")).toBe("Failed.");
  expect(signInMessage(new Error("Verify your email first."), "Failed.")).toBe("Verify your email first.");
  expect(signInMessage("odd", "Failed.")).toBe("Failed.");
});
