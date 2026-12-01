"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { Clock, UserCheck, UserX, Users } from "lucide-react";
import { auth, db } from "@/lib/firebase";
import { Card, StatCard, buttonPrimary, buttonSecondary } from "@/components/ui";
import CalendarAgendaSidebar from "@/components/CalendarAgendaSidebar";
import { useEntitlements } from "@/hooks/useTenantEntitlements";
import { useCalendarAgenda } from "@/hooks/useCalendarAgenda";

export default function DashboardPage() {
  const router = useRouter();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [error, setError] = useState("");
  const { features } = useEntitlements();
  const agenda = useCalendarAgenda((features.has("calendar") || features.has("leave")) ? tenantId : null);

  useEffect(() => {
    let unsubscribeList: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/login");
        return;
      }
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const tid = userSnap.data()?.tenantId;
        if (!tid) throw new Error("No company found for this account.");
        setTenantId(tid);

        unsubscribeList = onSnapshot(
          collection(db, "tenants", tid, "employees"),
          (snap) => {
            setTotal(snap.size);
            setActive(
              snap.docs.reduce(
                (count, employee) =>
                  count + (employee.data().status === "active" ? 1 : 0),
                0
              )
            );
          },
          (err) => setError(err.message)
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load dashboard data.");
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeList) unsubscribeList();
    };
  }, [router]);

  const inactive = total !== null && active !== null ? total - active : null;

  return (
    <main className="w-full max-w-none">
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]">
        <div>
          <section className="mb-8">
            <p className="mb-2 text-sm text-muted">Admin dashboard</p>
            <h2 className="text-3xl font-semibold">Workforce overview</h2>
            <p className="mt-2 text-muted">A quick look at your workforce.</p>
          </section>

          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {features.has("attendance") && <StatCard
                tone="violet"
                label="Present today"
                value="—"
                note="Attendance tracking isn't set up yet."
                icon={<Clock size={22} />}
              />}
              <StatCard
                tone="teal"
                label="Total employees"
                value={total ?? "-"}
                note="Everyone registered in your company."
                icon={<Users size={22} />}
              />
              <StatCard
                tone="blue"
                label="Active employees"
                value={active ?? "-"}
                note="Included in each payroll run."
                icon={<UserCheck size={22} />}
              />
              <StatCard
                tone="amber"
                label="Inactive employees"
                value={inactive ?? "-"}
                note="Not included in payroll runs."
                icon={<UserX size={22} />}
              />
            </div>

            <Card>
              <h2 className="mb-3 text-lg font-semibold">Quick actions</h2>
              <div className="flex flex-wrap gap-3">
                <Link href="/dashboard/employees" className={buttonPrimary}>
                  Manage employees
                </Link>
                {features.has("payroll") && <Link href="/dashboard/payroll" className={buttonSecondary}>
                  Run payroll
                </Link>}
              </div>
            </Card>
          </div>
        </div>

        {(features.has("calendar") || features.has("leave")) && <div>
          <section className="mb-8">
            <p className="mb-2 text-sm text-muted">Your schedule</p>
            <h2 className="text-3xl font-semibold">Current Agenda</h2>
            <p className="mt-2 text-muted">Company leave and events.</p>
          </section>
          <CalendarAgendaSidebar
            scope="admin"
            events={features.has("calendar") ? agenda.events : []}
            leaveRequests={features.has("leave") ? agenda.leaveRequests : []}
            calendarPreferences={agenda.calendarPreferences}
            loading={agenda.loading}
            eventsError={features.has("calendar") ? agenda.eventsError : ""}
            leaveError={features.has("leave") ? agenda.leaveError : ""}
            preferencesError={agenda.preferencesError}
          />
        </div>}
      </div>
    </main>
  );
}