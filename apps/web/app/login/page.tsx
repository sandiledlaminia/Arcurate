"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import type { Me } from "@/domain/companies/me";
import { api, ApiError } from "@/lib/api";
import { signInMessage } from "@/lib/sign-in-errors";
import { auth } from "@/lib/firebase";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import AuthBackground from "@/components/AuthBackground";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      await signInWithEmailAndPassword(auth, email, password);
      try {
        const me = await api<Me>("/me");
        router.push(me.role === "employee" ? "/portal" : "/dashboard");
      } catch (err) {
        const code = err instanceof ApiError ? err.code : "";
        if (code === "not_linked") {
          await signOut(auth);
          throw new Error(
            "This account is not linked to a company or employee profile. Employees must finish activation using their company's portal link; administrators need a company profile."
          );
        }
        if (code === "access_removed") {
          await signOut(auth);
          throw err;
        }
        // The portal explains these to the employee.
        if (code !== "employee_inactive" && code !== "email_not_verified") throw err;
        router.push("/portal");
      }
    } catch (err) {
      setMessage(signInMessage(err, "Could not log in. Please try again."));
      setLoading(false);
    }
  }

  return (
    <AuthBackground>
      <h1 className="mb-6 text-2xl font-bold">Log in</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          className="rounded border p-2"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className="rounded border p-2"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button
          className="rounded bg-black p-2 text-white disabled:opacity-50"
          disabled={loading}
        >
          {loading ? (
            <SegmentedLoadingIndicator label="Logging in" segmentSize={3} />
          ) : (
            "Log in"
          )}
        </button>
      </form>
      {message && <p className="mt-4 text-sm">{message}</p>}
      <p className="mt-4 text-sm text-muted">
        <Link href="/forgot-password" className="text-main underline">Forgot your password?</Link>
      </p>
      <p className="mt-2 text-sm text-muted">
        Need a company account?{" "}
        <Link href="/signup" className="text-main underline">
          Sign up
        </Link>
      </p>
    </AuthBackground>
  );
}