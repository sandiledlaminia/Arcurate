"use client";

import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, where, type Timestamp } from "firebase/firestore";
import { attendanceDay, ATTENDANCE_TIME_ZONE } from "@/lib/attendance";
import { parseAttendanceSchedule, summarizeAttendance, type AttendanceSchedule, type AttendanceStatus } from "@/lib/attendance-summary";
import { db } from "@/lib/firebase";
import { Avatar, Card } from "@/components/ui";
import { parseCalendarPreferences, type CalendarPreferences } from "@/lib/calendar";
import { useHolidayEvents } from "@/hooks/useHolidayEvents";

type Employee = { id: string; fullName: string; photoUrl?: string; startDate: string; status: string };
type Clock = { employeeId: string; checkInAt?: Timestamp; checkOutAt?: Timestamp; reviewStatus: string };
type Timesheet = { employeeId: string; hours: number };
type Leave = { employeeId: string; leaveType: string; startDate: string; endDate: string };
type Holiday = { category: string; startDate: string; endDate: string };

const colors: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-800",
  absent: "bg-red-100 text-red-800",
  "on leave": "bg-blue-100 text-blue-800",
  off: "bg-slate-100 text-slate-700",
  sick: "bg-violet-100 text-violet-800",
  late: "bg-amber-100 text-amber-800",
};

function DaySummary({ tenantId, day }: { tenantId: string; day: string }) {
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [clocks, setClocks] = useState<Clock[] | null>(null);
  const [timesheets, setTimesheets] = useState<Timesheet[] | null>(null);
  const [leave, setLeave] = useState<Leave[] | null>(null);
  const [schedule, setSchedule] = useState<AttendanceSchedule | null | undefined>();
  const [calendar, setCalendar] = useState<CalendarPreferences | null>(null);
  const [manualHolidays, setManualHolidays] = useState<Holiday[] | null>(null);
  const [error, setError] = useState("");
  const holidays = useHolidayEvents(calendar?.countryCode ?? "", Number(day.slice(0, 4)));

  useEffect(() => {
    const tenant = doc(db, "tenants", tenantId);
    const failed = (err: Error) => setError(err.message);
    const unsubscribers = [
      onSnapshot(collection(tenant, "employees"), (snapshot) => setEmployees(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Employee))), failed),
      onSnapshot(query(collection(tenant, "attendance"), where("day", "==", day)), (snapshot) => setClocks(snapshot.docs.map((item) => item.data() as Clock)), failed),
      onSnapshot(query(collection(tenant, "timesheets"), where("day", "==", day)), (snapshot) => setTimesheets(snapshot.docs.map((item) => item.data() as Timesheet)), failed),
      onSnapshot(query(collection(tenant, "leaveRequests"), where("status", "==", "approved")), (snapshot) => setLeave(snapshot.docs.map((item) => item.data() as Leave)), failed),
      onSnapshot(query(collection(tenant, "calendarEvents"), where("category", "==", "holiday")), (snapshot) => setManualHolidays(snapshot.docs.map((item) => item.data() as Holiday)), failed),
      onSnapshot(doc(tenant, "settings", "calendar"), (snapshot) => {
        try { setCalendar(parseCalendarPreferences(snapshot.exists() ? snapshot.data() : null)); }
        catch (err) { setError(err instanceof Error ? err.message : "Could not read the calendar settings."); }
      }, failed),
      onSnapshot(doc(tenant, "settings", "attendance"), (snapshot) => {
        try { setSchedule(parseAttendanceSchedule(snapshot.exists() ? snapshot.data() : null)); }
        catch (err) { setError(err instanceof Error ? err.message : "Could not read the schedule."); }
      }, failed),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [tenantId, day]);

  if (error || holidays.error) return <p role="alert" className="mt-4 text-sm text-danger">Could not load attendance summary: {error || holidays.error}</p>;
  if (!employees || !clocks || !timesheets || !leave || !manualHolidays || !calendar || schedule === undefined || holidays.loading) return <p className="mt-4 text-sm text-muted">Loading attendance…</p>;
  if (!schedule) return <p className="mt-4 text-sm text-muted">Configure the attendance schedule in Settings to calculate statuses and overtime.</p>;
  if (!calendar.countryCode) return <p className="mt-4 text-sm text-muted">Select the company country in Settings to calculate holiday statuses.</p>;
  const today = attendanceDay(new Date());
  const holiday = [...manualHolidays, ...holidays.events].some((event) => event.startDate <= day && event.endDate >= day);
  const visibleEmployees = employees.filter((employee) => employee.status === "active" && employee.startDate <= day);
  const time = (value?: Timestamp) => value
    ? value.toDate().toLocaleTimeString("en-GB", { timeZone: ATTENDANCE_TIME_ZONE, hour: "2-digit", minute: "2-digit" })
    : "—";

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-line"><th className="p-2">Employee</th><th className="p-2">Clock in</th><th className="p-2">Clock out</th><th className="p-2">Hours reported</th><th className="p-2">Overtime</th><th className="p-2">Status</th></tr></thead>
        <tbody>
          {visibleEmployees.map((employee) => {
            const clock = clocks.find((record) => record.employeeId === employee.id);
            const usableClock = clock?.reviewStatus === "rejected" ? undefined : clock;
            const sheet = timesheets.find((record) => record.employeeId === employee.id);
            const leaveTypes = leave.filter((request) => request.employeeId === employee.id && request.startDate <= day && request.endDate >= day).map((request) => request.leaveType);
            const summary = summarizeAttendance({
              day, today, schedule, checkIn: usableClock?.checkInAt?.toDate() ?? null,
              checkOut: usableClock?.checkOutAt?.toDate() ?? null, leaveTypes, holiday,
            });
            return (
              <tr key={employee.id} className="border-b border-line">
                <td className="p-2"><div className="flex items-center gap-3"><Avatar name={employee.fullName} photoUrl={employee.photoUrl} />{employee.fullName}</div></td>
                <td className="p-2">{time(clock?.checkInAt)}{clock?.reviewStatus === "rejected" && <span className="block text-xs text-danger">Rejected</span>}</td>
                <td className="p-2">{time(clock?.checkOutAt)}</td>
                <td className="p-2">{sheet ? `${sheet.hours} h` : "—"}</td>
                <td className="p-2">{summary.overtimeMinutes === null ? "—" : `${Math.floor(summary.overtimeMinutes / 60)}h ${summary.overtimeMinutes % 60}m`}</td>
                <td className="p-2"><div className="flex flex-wrap gap-1">{summary.statuses.length ? summary.statuses.map((status) => <span key={status} className={`rounded-full px-2 py-1 text-xs font-medium ${colors[status]}`}>{status}</span>) : "—"}</div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {visibleEmployees.length === 0 && <p className="mt-3 text-sm text-muted">No active employees for this date.</p>}
    </div>
  );
}

export default function AttendanceSummary({ tenantId }: { tenantId: string }) {
  const [day, setDay] = useState("");
  return (
    <Card>
      <h2 className="text-lg font-semibold">Attendance and timesheets</h2>
      <p className="mt-1 text-sm text-muted">Clock records and reported hours are unverified. Statuses use approved leave, public holidays and the current company schedule, including for past dates. Overtime excludes no breaks. Absence means no non-rejected clock-in on a past workday, not verified absence.</p>
      <label className="mt-4 block text-sm">Date<input className="field mt-1 max-w-xs" type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>
      {day ? <DaySummary key={`${tenantId}:${day}`} tenantId={tenantId} day={day} /> : <p className="mt-4 text-sm text-muted">Choose a date to view the summary.</p>}
    </Card>
  );
}
