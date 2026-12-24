"use client";

// Creates or opens a login, proves the email is theirs, then links the account.
// Used by employees activating their portal and by invited team members.

import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
} from "firebase/auth";
import Link from "next/link";
import { auth } from "@/lib/firebase";
import { PASSWORD_MIN_LENGTH, PASSWORD_RULE, signInMessage } from "@/lib/sign-in-errors";
import { buttonPrimary, buttonSecondary, Card } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

type AccountActivationProps = {
  label: string;
  title: string;
  help: string;
  // Set when the link has no ID in it.
  linkProblem: string | null;
  linkFailed: string;
  // Links the account once the email is verified, and opens the right page.
  onVerified: () => Promise<void>;
};

export default function AccountActivation({
  label, title, help, linkProblem, linkFailed, onVerified,
}: AccountActivationProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"create" | "signin">("create");
  const [verificationSent, setVerificationSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (linkProblem) {
      setError(linkProblem);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const credential =
        mode === "create"
          ? await createUserWithEmailAndPassword(
              auth,
              email.trim().toLowerCase(),
              password
            )
          : await signInWithEmailAndPassword(
              auth,
              email.trim().toLowerCase(),
              password
            );
      await sendEmailVerification(credential.user);
      setVerificationSent(true);
    } catch (err) {
      setError(signInMessage(err, "Could not start account activation. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function handleFinishActivation() {
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in again with the account you just used.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await user.reload();
      const refreshedUser = auth.currentUser;
      if (!refreshedUser?.emailVerified || !refreshedUser.email) {
        throw new Error("Verify your email first, then select this button again.");
      }
      await refreshedUser.getIdToken(true);
      await onVerified();
    } catch (err) {
      setError(signInMessage(err, linkFailed));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 py-12">
      <Card>
        <p className="mb-2 text-sm text-muted">{label}</p>
        <h1 className="mb-2 text-2xl font-semibold">{title}</h1>
        <p className="mb-6 text-sm text-muted">
          {help}
        </p>

        {!verificationSent ? (
          <>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <label className="block">
                <span className="field-label">Work email</span>
                <input
                  className="field"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              <label className="block">
                <span className="field-label">Password</span>
                <input
                  className="field"
                  type="password"
                  autoComplete={
                    mode === "create" ? "new-password" : "current-password"
                  }
                  minLength={mode === "create" ? PASSWORD_MIN_LENGTH : undefined}
                  aria-describedby={mode === "create" ? "password-rule" : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                {mode === "create" && (
                  <span id="password-rule" className="mt-1 block text-xs text-muted">{PASSWORD_RULE}</span>
                )}
              </label>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <button className={buttonPrimary} disabled={loading}>
                {loading
                  ? (
                    <span className="inline-flex items-center gap-2">
                      <SegmentedLoadingIndicator label="Activating account" segmentSize={3} />
                      Please wait...
                    </span>
                  )
                  : mode === "create"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
            <button
              type="button"
              className={`${buttonSecondary} mt-3 w-full`}
              onClick={() => {
                setError("");
                setMode((current) =>
                  current === "create" ? "signin" : "create"
                );
              }}
            >
              {mode === "create"
                ? "Already have an account? Sign in"
                : "Need an account? Create one"}
            </button>
            {mode === "signin" && (
              <p className="mt-3 text-center text-sm">
                <Link href="/forgot-password" className="underline">Forgot your password?</Link>
              </p>
            )}
          </>
        ) : (
          <div>
            <p className="mb-4 text-sm">
              A verification email was sent to{" "}
              <span className="font-medium">{auth.currentUser?.email}</span>.
              Verify it, then return here to finish.
            </p>
            {error && (
              <p role="alert" className="mb-4 text-sm text-danger">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={handleFinishActivation}
              className={`${buttonPrimary} w-full`}
              disabled={loading}
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <SegmentedLoadingIndicator label="Checking account verification" segmentSize={3} />
                  Checking...
                </span>
              ) : (
                "I verified my email"
              )}
            </button>
          </div>
        )}
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/login" className="underline">
            Return to log in
          </Link>
        </p>
      </Card>
    </main>
  );
}
