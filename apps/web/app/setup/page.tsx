"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { DEFAULT_APPEARANCE, needsCompanySetup, type Appearance } from "@/lib/appearance";
import { DEFAULT_CALENDAR_PREFERENCES } from "@/lib/calendar";
import { SADC_COUNTRIES } from "@/lib/holidays";
import AppearanceFields from "@/components/AppearanceFields";
import ScreenLoading from "@/components/ScreenLoading";
import { Card, Field, buttonPrimary } from "@/components/ui";

export default function CompanySetupPage() {
  const router = useRouter();
  const [tenantId, setTenantId] = useState("");
  const [uid, setUid] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [country, setCountry] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }
      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        const id = profile.data()?.tenantId;
        if (typeof id !== "string" || !id) throw new Error("No company is linked to this account.");
        if (profile.data()?.employeeId) {
          router.replace("/portal");
          return;
        }
        const [tenant, member, savedAppearance] = await Promise.all([
          getDoc(doc(db, "tenants", id)),
          getDoc(doc(db, "tenants", id, "members", user.uid)),
          getDoc(doc(db, "tenants", id, "settings", "appearance")),
        ]);
        if (!tenant.exists() || member.data()?.role !== "owner") {
          throw new Error("Only the company owner can complete setup.");
        }
        if (!needsCompanySetup(tenant.data(), savedAppearance.exists())) {
          router.replace("/dashboard");
          return;
        }
        if (!active) return;
        setTenantId(id);
        setUid(user.uid);
        setCompanyName(typeof tenant.data().name === "string" ? tenant.data().name : "your company");
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load company setup.");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [router]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenantId || !uid || saving) return;
    setSaving(true);
    setError("");
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, "tenants", tenantId, "settings", "appearance"), {
        ...appearance, updatedBy: uid, updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, "tenants", tenantId, "settings", "calendar"), {
        ...DEFAULT_CALENDAR_PREFERENCES, countryCode: country,
        updatedBy: uid, updatedAt: serverTimestamp(),
      });
      await batch.commit();
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save company setup.");
      setSaving(false);
    }
  }

  if (loading) return <ScreenLoading label="Loading company setup" />;

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <Card>
        <h1 className="text-2xl font-semibold">Set up {companyName || "your company"}</h1>
        <p className="mt-2 text-sm text-muted">Choose your company&apos;s look and country. You can change these later in Settings.</p>
        {tenantId && (
          <form onSubmit={save} className="mt-6 space-y-6">
            <AppearanceFields value={appearance} onChange={setAppearance} />
            <Field label="Company country" hint="Used to show national public holidays in the calendar.">
              <select className="field" required value={country} onChange={(event) => setCountry(event.target.value)}>
                <option value="">Select a country</option>
                {SADC_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </Field>
            <button type="submit" className={buttonPrimary} disabled={saving}>
              {saving ? "Saving..." : "Finish setup"}
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      </Card>
    </main>
  );
}
