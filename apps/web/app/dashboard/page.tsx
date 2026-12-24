"use client";

import Link from "next/link";
import { Banknote, CalendarClock, Clock, Plane, UserX, Users, Wallet } from "lucide-react";
import CalendarAgendaSidebar from "@/components/CalendarAgendaSidebar";
import { AttendanceStatusBadges } from "@/components/AttendanceSummary";
import PastPayrolls from "@/components/PastPayrolls";
import { Avatar, Card, CardHeader, StatCard, buttonSecondary } from "@/components/ui";
import { localTime } from "@/domain/attendance/clock";
import type { AttendanceDaySummary } from "@/domain/attendance/summary";
import type { Employee } from "@/domain/employees/employee";
import type { LeaveRequest } from "@/domain/leave/leave";
import { formatMoney } from "@/domain/money/money";
import type { PayrollPreview } from "@/domain/payroll/run";
import { can, type Permission } from "@/domain/permissions/permissions";
import { EVERY_MINUTE, useApiQuery, useMe } from "@/hooks/useApi";
import { useCalendarAgenda, useTodayDateKey } from "@/hooks/useCalendarAgenda";
import { errorMessage } from "@/lib/api";
import { formatCalendarDate, formatPeriod, leaveTypeLabels } from "@/lib/calendar";

const SHOWN = 6; // the most lines in one list, so the page stays short

const headerLink = "text-sm text-muted underline underline-offset-2";

// What each person sees depends on their role: attendance and leave for the
// owner and HR, payroll for the owner and the payroll administrator.
export default function DashboardPage() {
  const me = useMe().data;
  const may = (permission: Permission) => me !== undefined && can(me.role, permission);
  const seesPeople = may("attendance.read") && may("leave.read");
  const seesPayroll = may("payroll.preview");
  const timeZone = me?.company.timeZone ?? "UTC";
  const today = useTodayDateKey(timeZone);
  const period = today.slice(0, 7);

  const employeesQuery = useApiQuery<{ employees: Employee[] }>("/employees");
  const attendanceQuery = useApiQuery<AttendanceDaySummary>(seesPeople && today ? `/attendance/summary/${today}` : null, EVERY_MINUTE);
  const leaveQuery = useApiQuery<{ leaveRequests: LeaveRequest[] }>(seesPeople ? "/leave-requests" : null, EVERY_MINUTE);
  const payrollQuery = useApiQuery<PayrollPreview>(seesPayroll && period ? `/payroll/preview/${period}` : null);
  const agenda = useCalendarAgenda("company");

  const employees = employeesQuery.data?.employees;
  const active = employees?.filter((employee) => employee.status === "active").length;
  const inactive = employees && active !== undefined ? employees.length - active : undefined;

  const attendance = attendanceQuery.data;
  const present = attendance && !attendance.missing ? attendance.rows.filter((row) => row.checkInAt && !row.rejected).length : undefined;
  const requests = leaveQuery.data?.leaveRequests;
  const waiting = requests?.filter((request) => request.status === "pending");
  const away = requests && new Set(
    requests
      .filter((request) => request.status === "approved" && request.startDate <= today && today <= request.endDate)
      .map((request) => request.employeeId)
  ).size;
  const payroll = payrollQuery.data;

  const failed = employeesQuery.error;

  return (
    <main className="page">
      {failed && <p role="alert" className="text-sm text-danger">{errorMessage(failed, "Could not load the dashboard.")}</p>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {seesPeople && (
          <StatCard tone="violet" label="Present today" icon={<Clock size={20} />}
            value={present === undefined ? "–" : `${present} of ${attendance!.rows.length}`}
            note={attendance?.missing ? "Set the working hours in Settings" : "Clocked in so far"} />
        )}
        {seesPeople && (
          <StatCard tone="blue" label="On leave today" icon={<Plane size={20} />}
            value={away ?? "–"} note={waiting?.length ? `${waiting.length} waiting for approval` : "No requests waiting"} />
        )}
        <StatCard tone="teal" label="Active employees" icon={<Users size={20} />}
          value={active ?? "–"} note={inactive ? `${inactive} inactive` : "Included in payroll"} />
        {seesPayroll && !seesPeople && (
          <StatCard tone="violet" label="Inactive employees" icon={<UserX size={20} />} value={inactive ?? "–"} note="Not included in payroll" />
        )}
        {seesPayroll && !seesPeople && (
          <StatCard tone="blue" label="Cost to company" icon={<Banknote size={20} />}
            value={payroll ? formatMoney(payroll.totals.employerCostMinor, payroll.currency) : "–"} note="This month, with contributions" />
        )}
        {seesPayroll ? (
          <StatCard tone="amber" label={`Payroll for ${period ? formatPeriod(period) : "this month"}`} icon={<Wallet size={20} />}
            value={payroll ? (payroll.finalized ? "Finalized" : "Not run yet") : "–"}
            note={payroll ? `Net pay ${formatMoney(payroll.totals.netMinor, payroll.currency)}` : payrollQuery.error ? "Not available" : "Loading…"} />
        ) : (
          <StatCard tone="amber" label="Leave to review" icon={<CalendarClock size={20} />} value={waiting?.length ?? "–"} note="Requests waiting for you" />
        )}
      </div>

      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="page-column [&>:last-child]:flex-1">
          {seesPeople && (
            <Card flush>
              <CardHeader title="Leave waiting for you">
                <Link href="/dashboard/leave" className={headerLink}>All leave</Link>
              </CardHeader>
              {!waiting ? (
                <p className="px-5 py-3 text-sm text-muted">{leaveQuery.error ? errorMessage(leaveQuery.error, "Could not load leave.") : "Loading…"}</p>
              ) : waiting.length === 0 ? (
                <p className="px-5 py-3 text-sm text-muted">Nothing to review.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {waiting.slice(0, SHOWN).map((request) => (
                    <li key={request.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <Avatar name={request.employeeName} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{request.employeeName}</p>
                        <p className="text-muted">
                          {leaveTypeLabels[request.leaveType]} · {formatCalendarDate(request.startDate)}
                          {request.endDate !== request.startDate && ` – ${formatCalendarDate(request.endDate)}`}
                        </p>
                      </div>
                      <Link href="/dashboard/leave" className={buttonSecondary}>Review</Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {seesPeople && (
            <Card flush>
              <CardHeader title="Attendance today">
                <Link href="/dashboard/attendance" className={headerLink}>All attendance</Link>
              </CardHeader>
              {!attendance ? (
                <p className="px-5 py-3 text-sm text-muted">{attendanceQuery.error ? errorMessage(attendanceQuery.error, "Could not load attendance.") : "Loading…"}</p>
              ) : attendance.missing ? (
                <p className="px-5 py-3 text-sm text-muted">
                  First <Link className="underline" href={`/dashboard/settings?tab=${attendance.missing === "schedule" ? "time" : "company"}`}>set {attendance.missing === "schedule" ? "the working hours" : "your country"}</Link>.
                </p>
              ) : attendance.rows.length === 0 ? (
                <p className="px-5 py-3 text-sm text-muted">No active employees yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <tbody>
                      {[...attendance.rows]
                        .sort((a, b) => Number(!!b.checkInAt) - Number(!!a.checkInAt))
                        .slice(0, SHOWN)
                        .map((row) => (
                          <tr key={row.employeeId} className="first:border-t-0">
                            <td>
                              <span className="flex items-center gap-3 font-medium">
                                <Avatar name={row.fullName} photoUrl={row.photoUrl ?? undefined} />
                                {row.fullName}
                              </span>
                            </td>
                            <td className="whitespace-nowrap text-muted">
                              {row.checkInAt ? `In ${localTime(new Date(row.checkInAt), timeZone)}` : "Not clocked in"}
                              {row.checkOutAt && ` · Out ${localTime(new Date(row.checkOutAt), timeZone)}`}
                            </td>
                            <td className="text-right"><AttendanceStatusBadges row={row} /></td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {seesPayroll && payroll && (
            <Card flush>
              <CardHeader title={`Payroll for ${formatPeriod(period)}`}>
                <Link href="/dashboard/payroll" className={headerLink}>{payroll.finalized ? "Open payroll" : "Check and run"}</Link>
              </CardHeader>
              <dl className="grid grid-cols-2 gap-4 px-5 py-4 text-sm sm:grid-cols-4">
                {([
                  ["Gross pay", payroll.totals.grossMinor],
                  ["PAYE", payroll.totals.payeMinor],
                  ["Net pay", payroll.totals.netMinor],
                  ["Employer cost", payroll.totals.employerCostMinor],
                ] as const).map(([label, minor]) => (
                  <div key={label}>
                    <dt className="text-muted">{label}</dt>
                    <dd className="mt-0.5 font-semibold">{formatMoney(minor, payroll.currency)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
          {seesPayroll && !seesPeople && <PastPayrolls />}
        </div>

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
    </main>
  );
}
