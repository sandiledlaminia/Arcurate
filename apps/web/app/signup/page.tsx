"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { api } from "@/lib/api";
import { auth } from "@/lib/firebase";
import { PASSWORD_MIN_LENGTH, PASSWORD_RULE, signInMessage } from "@/lib/sign-in-errors";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import AuthPage from "@/components/AuthPage";
import { Field, buttonPrimary } from "@/components/ui";

async function createOrOpenLogin(email: string, password: string) {
  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch (error) {
    if (!(error instanceof FirebaseError) || error.code !== "auth/email-already-in-use") throw error;
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      throw new Error("This email already has a login. Use its password here, or select Log in.");
    }
  }
}

export default function SignupPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      // If an earlier try created the sign-in but not the company, carry on
      // from there instead of failing with "email already in use".
      if (auth.currentUser?.email !== email.trim().toLowerCase()) {
        await createOrOpenLogin(email.trim(), password);
      }
      await api("/companies", "POST", { name: companyName });
      router.replace("/setup");
    } catch (err: unknown) {
      setMessage(signInMessage(err, "Could not create the account. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthPage title="Create your company" note="You can add your people once it is set up.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Company name">
          <input
            className="field"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            required
          />
        </Field>
        <Field label="Email">
          <input
            className="field"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Password">
          <input
            className="field"
            type="password"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            aria-describedby="password-rule"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <p id="password-rule" className="text-xs text-muted">{PASSWORD_RULE}</p>
        <button
          className={buttonPrimary}
          disabled={loading}
        >
          {loading ? (
            <span className="inline-flex items-center gap-2">
              <SegmentedLoadingIndicator label="Creating account" segmentSize={3} />
              Creating...
            </span>
          ) : (
            "Sign up"
          )}
        </button>
      </form>
      {message && <p role="alert" className="mt-4 text-sm">{message}</p>}
      <p className="mt-4 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-main underline">
          Log in
        </Link>
      </p>
    </AuthPage>
  );
}