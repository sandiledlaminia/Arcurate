"use client";

import Link from "next/link";
import CalendarAgendaSidebar from "@/components/CalendarAgendaSidebar";
import { useEmployeePortal } from "@/components/EmployeePortalLayout";
import { Card, CardHeader, ReviewBadge, buttonPrimary } from "@/components/ui";
import type { Timesheet } from "@/domain/attendance/timesheet";
import type { LeaveRequest } from "@/domain/leave/leave";
import { formatMoney } from "@/domain/money/money";
import type { SavedPayslip } from "@/domain/payroll/run";
import { useApiQuery } from "@/hooks/useApi";
import { useCalendarAgenda } from "@/hooks/useCalendarAgenda";
import { errorMessage } from "@/lib/api";
import { formatCalendarDate, formatPeriod, leaveTypeLabels } from "@/lib/calendar";

const SHOWN = 4; // the most lines in one list
const headerLink = "text-sm text-muted underline underline-offset-2";

// One line in place of a list: while loading, after a fault, or when empty.
function ListNote({ query, empty }: { query: { isPending: boolean; error: unknown }; empty: string }) {
  if (query.error) return <p role="alert" className="px-5 py-4 text-sm text-danger">{errorMessage(query.error, "Could not load this.")}</p>;
  return <p className="px-5 py-4 text-sm text-muted">{query.isPending ? "Loading…" : empty}</p>;
}

export default function EmployeePortalHome() {
  const { employeeName } = useEmployeePortal();
  const agenda = useCalendarAgenda("own");
  const leaveQuery = useApiQuery<{ leaveRequests: LeaveRequest[] }>("/me/leave-requests");
  const payslipQuery = useApiQuery<{ payslips: SavedPayslip[] }>("/me/payslips");
  const hoursQuery = useApiQuery<{ timesheets: Timesheet[] }>("/me/timesheets");
  const leave = leaveQuery.data?.leaveRequests.slice(0, SHOWN) ?? [];
  const payslips = payslipQuery.data?.payslips.slice(0, SHOWN) ?? [];
  const hours = hoursQuery.data?.timesheets.slice(0, SHOWN) ?? [];
  const firstName = employeeName.trim().split(/\s+/)[0] || employeeName;

  return (
    <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="page-column">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">Welcome, {firstName}</h2>
          <Link href="/portal/attendance" className={buttonPrimary}>Clock in or out</Link>
        </div>

        <Card flush>
          <CardHeader title="Your leave"><Link href="/portal/leave" className={headerLink}>Request leave</Link></CardHeader>
          {leave.length === 0 && <ListNote query={leaveQuery} empty="You have not asked for any leave yet." />}
          <ul className="divide-y divide-line">
            {leave.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <span>
                  <span className="font-medium">{leaveTypeLabels[request.leaveType]}</span>
                  <span className="block text-muted">
                    {formatCalendarDate(request.startDate)}
                    {request.endDate !== request.startDate && ` – ${formatCalendarDate(request.endDate)}`}
                  </span>
                </span>
                <ReviewBadge status={request.status} />
              </li>
            ))}
          </ul>
        </Card>

        <div className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-2">
          <Card flush>
            <CardHeader title="Your payslips"><Link href="/portal/payslips" className={headerLink}>All payslips</Link></CardHeader>
            {payslips.length === 0 && <ListNote query={payslipQuery} empty="They appear here once payroll is finalized." />}
            <ul className="divide-y divide-line">
              {payslips.map((payslip) => (
                <li key={payslip.id} className="flex justify-between gap-4 px-5 py-3 text-sm">
                  <span>{formatPeriod(payslip.period)}</span>
                  <span className="font-medium">{formatMoney(payslip.netMinor, payslip.currency)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card flush>
            <CardHeader title="Your hours"><Link href="/portal/attendance" className={headerLink}>Report hours</Link></CardHeader>
            {hours.length === 0 && <ListNote query={hoursQuery} empty="You have not reported any hours yet." />}
            <ul className="divide-y divide-line">
              {hours.map((entry) => (
                <li key={entry.day} className="flex justify-between gap-4 px-5 py-3 text-sm">
                  <span>{formatCalendarDate(entry.day, { weekday: "short", day: "numeric", month: "short" })}</span>
                  <span className="font-medium">{entry.hours} h</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <CalendarAgendaSidebar
        scope="employee"
        events={agenda.events}
        leaveRequests={agenda.leaveRequests}
        calendarPreferences={agenda.calendarPreferences}
        loading={agenda.loading}
        eventsError={agenda.eventsError}
        leaveError={agenda.leaveError}
        preferencesError={agenda.preferencesError}
      />
    </div>
  );
}
