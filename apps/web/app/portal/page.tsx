"use client";

import Link from "next/link";
import { Clock, Wallet } from "lucide-react";
import { Card } from "@/components/ui";
import { useEmployeePortal } from "@/components/EmployeePortalLayout";
import CalendarAgendaSidebar from "@/components/CalendarAgendaSidebar";
import { useEntitlements } from "@/hooks/useTenantEntitlements";
import { useCalendarAgenda } from "@/hooks/useCalendarAgenda";

export default function EmployeePortalHome() {
  const { employeeName, companyName, tenantId, employeeId } = useEmployeePortal();
  const { features } = useEntitlements();
  const agenda = useCalendarAgenda((features.has("calendar") || features.has("leave")) ? tenantId : null, employeeId);
  const firstName = employeeName.trim().split(/\s+/)[0] || employeeName;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]">
      <div>
        <section className="mb-8">
          <p className="mb-2 text-sm text-muted">Employee self-service</p>
          <h2 className="text-3xl font-semibold">Welcome, {firstName}</h2>
          <p className="mt-2 text-muted">
            Manage leave requests and access your payslips for {companyName}.
          </p>
        </section>
        <div className="grid gap-4 md:grid-cols-2">
          {features.has("leave") && <Link href="/portal/leave" className="block">
            <Card className="h-full transition-colors hover-tint">
              <Clock size={24} />
              <h3 className="mt-5 text-lg font-semibold">Request time off</h3>
              <p className="mt-2 text-sm text-muted">
                Submit leave dates and follow each request as it is reviewed.
              </p>
              <p className="mt-5 text-sm font-medium">Open leave requests →</p>
            </Card>
          </Link>}
          {features.has("payroll") && <Link href="/portal/payslips" className="block">
            <Card className="h-full transition-colors hover-tint">
              <Wallet size={24} />
              <h3 className="mt-5 text-lg font-semibold">View payslips</h3>
              <p className="mt-2 text-sm text-muted">
                Review finalized payslips and download a copy for your records.
              </p>
              <p className="mt-5 text-sm font-medium">Open payslips →</p>
            </Card>
          </Link>}
        </div>
      </div>

      {(features.has("calendar") || features.has("leave")) && <div>
        <section className="mb-8">
          <p className="mb-2 text-sm text-muted">Your schedule</p>
          <h2 className="text-3xl font-semibold">Current Agenda</h2>
          <p className="mt-2 text-muted">Your leave and company events.</p>
        </section>
        <CalendarAgendaSidebar
          scope="employee"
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
  );
}
