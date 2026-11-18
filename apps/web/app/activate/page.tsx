"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import Link from "next/link";
import { auth, db } from "@/lib/firebase";
import { buttonPrimary, buttonSecondary, Card } from "@/components/ui";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";

function EmployeeActivationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tenantId = searchParams.get("tenantId") ?? "";
  const employeeId = searchParams.get("employeeId") ?? "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"create" | "signin">("create");
  const [verificationSent, setVerificationSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!tenantId || !employeeId) {
      setError("This activation link is incomplete. Ask your company for a new one.");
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
      setError(
        err instanceof Error
          ? err.message
          : "Could not start account activation. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleFinishActivation() {
    const user = auth.currentUser;
    if (!user) {
      setError("Sign in with the account you used to activate the portal.");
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
      await setDoc(doc(db, "users", refreshedUser.uid), {
        tenantId,
        employeeId,
        email: refreshedUser.email,
      });
      router.replace("/portal");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not link this account to the employee profile."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 py-12">
      <Card>
        <p className="mb-2 text-sm text-muted">Employee self-service</p>
        <h1 className="mb-2 text-2xl font-semibold">Activate your portal</h1>
        <p className="mb-6 text-sm text-muted">
          Use the work email your company added to your employee profile.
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
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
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
          </>
        ) : (
          <div>
            <p className="mb-4 text-sm">
              A verification email was sent to{" "}
              <span className="font-medium">{auth.currentUser?.email}</span>.
              Verify it, then return here to finish linking your profile.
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

export default function EmployeeActivationPage() {
  return (
    <Suspense
      fallback={
        <main className="flex items-center gap-3 p-8 text-sm text-muted">
          <SegmentedLoadingIndicator label="Loading account activation" />
          <span>Loading...</span>
        </main>
      }
    >
      <EmployeeActivationForm />
    </Suspense>
  );
}
