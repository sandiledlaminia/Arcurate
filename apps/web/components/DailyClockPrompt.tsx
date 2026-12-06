"use client";

import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Clock } from "lucide-react";
import { db } from "@/lib/firebase";
import { attendanceDay } from "@/lib/attendance";
import { ClockError, clockSelfService, isMorning } from "@/lib/clock";

type Identity = { uid: string; tenantId: string; employeeId: string; employeeName: string };

// Shown once per day, before the portal. Clocking in is optional.
export default function DailyClockPrompt({ identity, children }: { identity: Identity; children: React.ReactNode }) {
  const day = attendanceDay(new Date());
  const key = `clock-prompt:${identity.uid}:${day}`;
  const [state, setState] = useState<"checking" | "prompt" | "done">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function check() {
      if (!isMorning(new Date())) return "done" as const;
      if (localStorage.getItem(key)) return "done" as const;
      try {
        const record = await getDoc(doc(db, "tenants", identity.tenantId, "attendance", `${identity.employeeId}__${day}`));
        return record.exists() ? "done" as const : "prompt" as const;
      } catch {
        return "done" as const;
      }
    }
    void check().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [key, day, identity.tenantId, identity.employeeId]);

  function proceed() {
    localStorage.setItem(key, "1");
    setState("done");
  }

  async function clockIn() {
    setBusy(true);
    setError("");
    try {
      await clockSelfService(db, { ...identity, action: "check-in" });
      proceed();
    } catch (err) {
      if (err instanceof ClockError && err.message.includes("already")) proceed();
      else setError(err instanceof Error ? err.message : "Could not clock in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "done") return <>{children}</>;
  if (state === "checking") return null;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <Clock size={40} />
      <h2 className="text-xl font-semibold">Good day, {identity.employeeName}</h2>
      <p className="text-sm text-muted">Are you at work? Clock in to start your day, or continue to the portal without clocking in.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <button type="button" onClick={clockIn} disabled={busy} className="flex-1 bg-brand px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60">
          {busy ? "Clocking in…" : "Clock in"}
        </button>
        <button type="button" onClick={proceed} disabled={busy} className="flex-1 border border-line px-4 py-2.5 text-sm hover-tint disabled:opacity-60">
          Proceed to portal
        </button>
      </div>
    </div>
  );
}
