"use client";

import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { isDocumentId } from "@/lib/attendance";
import { useTenantEntitlements } from "@/hooks/useTenantEntitlements";
import { SuspendedCompany, FeatureUnavailable } from "@/components/EntitlementScreens";
import { buttonPrimary, buttonSecondary, Card } from "@/components/ui";

type LinkData = { tenantId: string; tagId: string; requestId: string };

export default function AttendPage() {
  const [link, setLink] = useState<LinkData | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("Preparing attendance...");
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitted = useRef(false);
  const entitlements = useTenantEntitlements(user && link ? link.tenantId : null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const tenantId = url.searchParams.get("tenant");
    const tagId = url.searchParams.get("tag");
    let attendanceLink: LinkData | null = null;
    if (isDocumentId(tenantId) && isDocumentId(tagId)) {
      const key = `attendance:${tenantId}:${tagId}`;
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const requestId = (navigation?.type === "reload" && sessionStorage.getItem(key)) || crypto.randomUUID();
      sessionStorage.setItem(key, requestId);
      attendanceLink = { tenantId, tagId, requestId };
    }
    const unsubscribe = onAuthStateChanged(auth, (current) => {
      if (!attendanceLink) setMessage("This attendance link is invalid.");
      setLink(attendanceLink);
      setUser(current);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  async function submit(current: User, attendanceLink: LinkData) {
    setBusy(true);
    setFailed(false);
    setMessage("Marking attendance...");
    try {
      const token = await current.getIdToken();
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(attendanceLink),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not mark attendance.");
      const messages: Record<string, string> = {
        "check-in": "Checked in.",
        "check-out": "Checked out.",
        duplicate: "Already checked in. Wait at least one minute before checking out.",
        complete: "Your check-in and check-out have already been recorded today.",
      };
      if (typeof result.action !== "string" || !Object.hasOwn(messages, result.action) || typeof result.day !== "string") {
        throw new Error("Invalid attendance response.");
      }
      setMessage(`${messages[result.action]} ${result.day}. This is unverified and subject to review.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not mark attendance.");
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!link || !user || !entitlements?.value || entitlements.value.suspended || !entitlements.value.features.has("attendance") || submitted.current) return;
    submitted.current = true;
    void submit(user, link);
  }, [link, user, entitlements]);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setSigningIn(false);
    }
  }

  if (user && link && entitlements?.value?.suspended) return <SuspendedCompany />;
  if (user && link && entitlements?.value && !entitlements.value.features.has("attendance")) return <main className="mx-auto max-w-lg p-8"><FeatureUnavailable /></main>;

  return (
    <main className="mx-auto max-w-lg p-8">
      <Card>
        <h1 className="text-2xl font-semibold">Attendance</h1>
        <p role="status" className="mt-4 text-sm">{entitlements?.error || message}</p>
        {link && authReady && !user && (
          <form onSubmit={signIn} className="mt-5 flex flex-col gap-3">
            <p className="text-sm">Sign in to record this tap automatically.</p>
            <input aria-label="Email" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="border border-line bg-surface p-2" />
            <input aria-label="Password" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="border border-line bg-surface p-2" />
            <button disabled={signingIn} className={buttonPrimary}>Sign in</button>
          </form>
        )}
        {link && user && !busy && failed && (
          <button type="button" className={`${buttonSecondary} mt-5`} onClick={() => void submit(user, link)}>Retry this tap</button>
        )}
      </Card>
    </main>
  );
}
