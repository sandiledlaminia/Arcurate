"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where, type Timestamp } from "firebase/firestore";
import { attendanceDay, ATTENDANCE_TIME_ZONE } from "@/lib/attendance";
import { attendanceEmployeeIssue, attendanceEmployeesForDay, parseAttendanceSchedule, summarizeAttendance, type AttendanceSchedule, type AttendanceStatus } from "@/lib/attendance-summary";
import { auth, db } from "@/lib/firebase";
import { Avatar, Card, buttonSecondary } from "@/components/ui";
import TimesheetMatrix from "@/components/TimesheetMatrix";
import { parseCalendarPreferences, type CalendarPreferences } from "@/lib/calendar";
import { useHolidayEvents } from "@/hooks/useHolidayEvents";

type Employee = { id: string; fullName: string; photoUrl?: string; startDate: string; status: string };
type Clock = { id: string; employeeId: string; checkInAt?: Timestamp; checkOutAt?: Timestamp; reviewStatus: string };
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
  const [dataError, setDataError] = useState("");
  const [detailsError, setDetailsError] = useState("");
  const [reviewError, setReviewError] = useState("");
  const holidays = useHolidayEvents(calendar?.countryCode ?? "", Number(day.slice(0, 4)));

  useEffect(() => {
    const tenant = doc(db, "tenants", tenantId);
    const dataFailed = (err: Error) => setDataError(err.message);
    const detailsFailed = (err: Error) => setDetailsError(err.message);
    const unsubscribers = [
      onSnapshot(collection(tenant, "employees"), (snapshot) => setEmployees(snapshot.docs.map((item) => ({ ...item.data(), id: item.id } as Employee))), dataFailed),
      onSnapshot(query(collection(tenant, "attendance"), where("day", "==", day)), (snapshot) => setClocks(snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as Clock)), detailsFailed),
      onSnapshot(query(collection(tenant, "timesheets"), where("day", "==", day)), (snapshot) => setTimesheets(snapshot.docs.map((item) => item.data() as Timesheet)), dataFailed),
      onSnapshot(query(collection(tenant, "leaveRequests"), where("status", "==", "approved")), (snapshot) => setLeave(snapshot.docs.map((item) => item.data() as Leave)), detailsFailed),
      onSnapshot(query(collection(tenant, "calendarEvents"), where("category", "==", "holiday")), (snapshot) => setManualHolidays(snapshot.docs.map((item) => item.data() as Holiday)), detailsFailed),
      onSnapshot(doc(tenant, "settings", "calendar"), (snapshot) => {
        try { setCalendar(parseCalendarPreferences(snapshot.exists() ? snapshot.data() : null)); }
        catch (err) { setDetailsError(err instanceof Error ? err.message : "Could not read the calendar settings."); }
      }, detailsFailed),
      onSnapshot(doc(tenant, "settings", "attendance"), (snapshot) => {
        try { setSchedule(parseAttendanceSchedule(snapshot.exists() ? snapshot.data() : null)); }
        catch (err) { setDetailsError(err instanceof Error ? err.message : "Could not read the schedule."); }
      }, detailsFailed),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [tenantId, day]);

  if (dataError) return <p role="alert" className="mt-4 text-sm text-danger">Could not load reported hours: {dataError}</p>;
  if (!employees || !timesheets) return <p className="mt-4 text-sm text-muted">Loading attendance and timesheets…</p>;
  const detailsPending = !clocks || !leave || !manualHolidays || !calendar || schedule === undefined || holidays.loading;
  const detailFailure = detailsError || holidays.error;
  const detailsMessage = detailFailure
    ? `Could not calculate attendance statuses or overtime: ${detailFailure}`
    : detailsPending
      ? "Loading attendance details…"
      : !schedule
        ? "Configure the attendance schedule in Settings to calculate statuses and overtime."
        : !calendar?.countryCode
          ? "Select the company country in Settings to calculate holiday statuses and overtime."
          : "";
  const today = attendanceDay(new Date());
  const visibleEmployees = attendanceEmployeesForDay(employees, day, timesheets);
  const time = (value?: Timestamp) => value
    ? value.toDate().toLocaleTimeString("en-GB", { timeZone: ATTENDANCE_TIME_ZONE, hour: "2-digit", minute: "2-digit" })
    : "—";
  async function review(id: string, status: "approved" | "rejected") {
    setReviewError("");
    try {
      await updateDoc(doc(db, "tenants", tenantId, "attendance", id), {
        reviewStatus: status, reviewedBy: auth.currentUser?.uid, reviewedAt: serverTimestamp(),
      });
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Could not update attendance.");
    }
  }

  return (
    <div className="mt-4 overflow-x-auto">
      {reviewError && <p role="alert" className="mb-3 text-sm text-danger">{reviewError}</p>}
      {detailsMessage && <p role={detailFailure ? "alert" : undefined} className={`mb-3 text-sm ${detailFailure ? "text-danger" : "text-muted"}`}>{detailsMessage}</p>}
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-line"><th className="p-2">Employee</th><th className="p-2">Clock in</th><th className="p-2">Clock out</th><th className="p-2">Hours reported</th><th className="p-2">Overtime</th><th className="p-2">Status</th></tr></thead>
        <tbody>
          {visibleEmployees.map((employee) => {
            const clock = clocks?.find((record) => record.employeeId === employee.id);
            const usableClock = clock?.reviewStatus === "rejected" ? undefined : clock;
            const sheet = timesheets.find((record) => record.employeeId === employee.id);
            const employeeIssue = attendanceEmployeeIssue(employee, day);
            const summary = !employeeIssue && !detailsMessage && schedule && leave && manualHolidays
              ? summarizeAttendance({
                  day, today, schedule, checkIn: usableClock?.checkInAt?.toDate() ?? null,
                  checkOut: usableClock?.checkOutAt?.toDate() ?? null,
                  leaveTypes: leave.filter((request) => request.employeeId === employee.id && request.startDate <= day && request.endDate >= day).map((request) => request.leaveType),
                  holiday: [...manualHolidays, ...holidays.events].some((event) => event.startDate <= day && event.endDate >= day),
                })
              : null;
            return (
              <tr key={employee.id} className="border-b border-line">
                <td className="p-2"><div className="flex items-center gap-3"><Avatar name={employee.fullName} photoUrl={employee.photoUrl} /><div>{employee.fullName}{employeeIssue && <span className="block text-xs text-muted">{employeeIssue}</span>}</div></div></td>
                <td className="p-2">
                  {time(clock?.checkInAt)}
                  {clock?.reviewStatus === "rejected" && <span className="block text-xs text-danger">Rejected</span>}
                  {clock?.reviewStatus === "approved" && <span className="block text-xs text-muted">Approved</span>}
                  {clock?.reviewStatus === "pending" && <span className="mt-1 flex gap-1">
                    {(["approved", "rejected"] as const).map((status) => (
                      <button key={status} type="button" className={buttonSecondary} onClick={() => void review(clock.id, status)}>{status === "approved" ? "Approve" : "Reject"}</button>
                    ))}
                  </span>}
                </td>
                <td className="p-2">{time(clock?.checkOutAt)}</td>
                <td className="p-2">{sheet ? `${sheet.hours} h` : "—"}</td>
                <td className="p-2">{summary?.overtimeMinutes == null ? "—" : `${Math.floor(summary.overtimeMinutes / 60)}h ${summary.overtimeMinutes % 60}m`}</td>
                <td className="p-2"><div className="flex flex-wrap gap-1">{!summary ? "Not calculated" : summary.statuses.length ? summary.statuses.map((status) => <span key={status} className={`rounded-full px-2 py-1 text-xs font-medium ${colors[status]}`}>{status}</span>) : "—"}</div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {visibleEmployees.length === 0 && <p className="mt-3 text-sm text-muted">No active employees or submitted timesheets for this date.</p>}
    </div>
  );
}

export default function AttendanceSummary({ tenantId }: { tenantId: string }) {
  return <Suspense fallback={null}><AttendanceSummaryContent tenantId={tenantId} /></Suspense>;
}

function AttendanceSummaryContent({ tenantId }: { tenantId: string }) {
  const requested = useSearchParams().get("day") ?? "";
  const [day, setDay] = useState(/^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : attendanceDay(new Date()));
  return (
    <div className="space-y-6">
    <TimesheetMatrix tenantId={tenantId} selectedDay={day} onSelectDay={setDay} />
    <Card>
            <h2 className="text-lg font-semibold">Attendance for {day}</h2>
            <p className="mt-1 text-sm text-muted">Clock records and reported hours are unverified; absence means no approved clock-in on a past workday. Days use Africa/Johannesburg time.</p>
            <DaySummary key={`${tenantId}:${day}`} tenantId={tenantId} day={day} />
    </Card>
          </div>
  );
}
