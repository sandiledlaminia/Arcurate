"use client";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { buttonSecondary, Card } from "@/components/ui";

export function SuspendedCompany() {
  return <main className="mx-auto max-w-lg p-8"><Card><h1 className="text-2xl font-semibold">Company suspended</h1><p className="mt-3 text-sm text-muted">Your company&apos;s access has been suspended. Please contact your administrator or Arcurate support.</p><button className={`${buttonSecondary} mt-5`} onClick={() => void signOut(auth)}>Log out</button></Card></main>;
}
export function FeatureUnavailable() {
  return <div role="alert" className="border border-line bg-surface p-6"><h2 className="text-lg font-semibold">Feature unavailable</h2><p className="mt-2 text-sm text-muted">This feature is not enabled for your company. Contact your administrator.</p></div>;
}
