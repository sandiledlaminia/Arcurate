"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, collection, writeBatch, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import SegmentedLoadingIndicator from "@/components/SegmentedLoadingIndicator";
import AuthBackground from "@/components/AuthBackground";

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
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = cred.user.uid;

      const tenantRef = doc(collection(db, "tenants"));
      const batch = writeBatch(db);

      batch.set(tenantRef, {
        name: companyName,
        ownerUid: uid,
        setupRequired: true,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, "tenants", tenantRef.id, "members", uid), {
        email,
        role: "owner",
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, "users", uid), {
        tenantId: tenantRef.id,
        email,
      });

      await batch.commit();
      router.replace("/setup");
    } catch (err: unknown) {
      setMessage(
        err instanceof Error ? err.message : "Could not create the account."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthBackground>
      <h1 className="mb-6 text-2xl font-bold">Create your company</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          className="rounded border p-2"
          placeholder="Company name"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          required
        />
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
          placeholder="Password (6+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button
          className="rounded bg-black p-2 text-white disabled:opacity-50"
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
      {message && <p className="mt-4 text-sm">{message}</p>}
      <p className="mt-4 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-main underline">
          Log in
        </Link>
      </p>
    </AuthBackground>
  );
}