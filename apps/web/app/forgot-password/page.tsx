"use client";

import { useState } from "react";
import Link from "next/link";
import { FirebaseError } from "firebase/app";
import { sendPasswordResetEmail } from "firebase/auth";
import BusyLabel from "@/components/BusyLabel";
import AuthPage from "@/components/AuthPage";
import { Field, buttonPrimary } from "@/components/ui";
import { auth } from "@/lib/firebase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    setMessage("");
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      const code = error instanceof FirebaseError ? error.code : "";
      // Never reveal whether an email has a login.
      if (code !== "auth/user-not-found") {
        setMessage(code === "auth/too-many-requests"
          ? "Too many tries. Wait a few minutes, then try again."
          : code === "auth/invalid-email"
            ? "Enter a valid email address."
            : "Could not send the email. Check your connection and try again.");
        setSending(false);
        return;
      }
    }
    setMessage("If that email has a login, a link to choose a new password is on its way. Look in your spam folder too.");
    setSending(false);
  }

  return (
    <AuthPage title="Forgot your password?" note="Enter your email and we will send you a link to choose a new one.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="Email">
          <input
            className="field"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <button className={buttonPrimary} disabled={sending}>
          <BusyLabel busy={sending} label="Sending">Send link</BusyLabel>
        </button>
      </form>
      {message && <p role="status" className="mt-4 text-sm">{message}</p>}
      <p className="mt-4 text-sm text-muted">
        <Link href="/login" className="text-main underline">Return to log in</Link>
      </p>
    </AuthPage>
  );
}
