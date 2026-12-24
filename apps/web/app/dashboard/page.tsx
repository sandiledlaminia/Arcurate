"use client";

import Link from "next/link";
import { Clock, UserCheck, UserX, Users } from "lucide-react";
import type { Employee } from "@/domain/employees/employee";
import { can } from "@/domain/permissions/permissions";
import { useApiQuery, useMe } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";
import { Card, StatCard, buttonPrimary, buttonSecondary } from "@/components/ui";
import CalendarAgendaSidebar from "@/components/CalendarAgendaSidebar";
import { useCalendarAgenda } from "@/hooks/useCalendarAgenda";

export default function DashboardPage() {
  const { data, error: loadError } = useApiQuery<{ employees: Employee[] }>("/employees");
  const role = useMe().data?.role;
  const canRunPayroll = role !== undefined && can(role, "payroll.preview");
  const agenda = useCalendarAgenda("company");
  const error = loadError ? errorMessage(loadError, "Could not load dashboard data.") : "";
  const total = data ? data.employees.length : null;
  const active = data ? data.employees.filter((employee) => employee.status === "active").length : null;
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
              <StatCard
                tone="violet"
                label="Present today"
                value="—"
                note="Attendance tracking isn't set up yet."
                icon={<Clock size={22} />}
              />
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
                {canRunPayroll && (
                  <Link href="/dashboard/payroll" className={buttonSecondary}>
                    Run payroll
                  </Link>
                )}
              </div>
            </Card>
          </div>
        </div>

        <div>
          <section className="mb-8">
            <p className="mb-2 text-sm text-muted">Your schedule</p>
            <h2 className="text-3xl font-semibold">Current Agenda</h2>
            <p className="mt-2 text-muted">{agenda.showLeave ? "Company leave and events." : "Company events."}</p>
          </section>
          <CalendarAgendaSidebar
            scope="admin"
            events={agenda.events}
            leaveRequests={agenda.leaveRequests}
            calendarPreferences={agenda.calendarPreferences}
            loading={agenda.loading}
            eventsError={agenda.eventsError}
            leaveError={agenda.leaveError}
            showLeave={agenda.showLeave}
            preferencesError={agenda.preferencesError}
          />
        </div>
      </div>
    </main>
  );
}