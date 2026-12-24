"use client";

import { useState } from "react";
import { localTime } from "@/domain/attendance/clock";
import type { AttendanceDaySummary, AttendanceStatus } from "@/domain/attendance/summary";
import { Avatar, Card } from "@/components/ui";
import { useApiQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";

const colors: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-800",
  absent: "bg-red-100 text-red-800",
  "on leave": "bg-blue-100 text-blue-800",
  off: "bg-slate-100 text-slate-700",
  sick: "bg-violet-100 text-violet-800",
  late: "bg-amber-100 text-amber-800",
};

function DaySummary({ day, timeZone }: { day: string; timeZone: string }) {
  const { data, error } = useApiQuery<AttendanceDaySummary>(`/attendance/summary/${day}`);

  if (error) return <p role="alert" className="mt-4 text-sm text-danger">Could not load attendance summary: {errorMessage(error, "unknown error")}</p>;
  if (!data) return <p className="mt-4 text-sm text-muted">Loading attendance…</p>;
  if (data.missing === "schedule") return <p className="mt-4 text-sm text-muted">Configure the attendance schedule in Settings to calculate statuses and overtime.</p>;
  if (data.missing === "country") return <p className="mt-4 text-sm text-muted">Select the company country in Settings to calculate holiday statuses.</p>;
  const time = (value: string | null) => value ? localTime(new Date(value), timeZone) : "—";

  return (
    <div className="mt-4 overflow-x-auto">
      {data.holidaysUnknown && <p role="status" className="mb-3 text-sm text-danger">Public holidays could not be checked, so nobody is marked absent or late. Try again later.</p>}
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-line"><th className="p-2">Employee</th><th className="p-2">Clock in</th><th className="p-2">Clock out</th><th className="p-2">Hours reported</th><th className="p-2">Overtime</th><th className="p-2">Status</th></tr></thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.employeeId} className="border-b border-line">
              <td className="p-2"><div className="flex items-center gap-3"><Avatar name={row.fullName} photoUrl={row.photoUrl ?? undefined} />{row.fullName}</div></td>
              <td className="p-2">{time(row.checkInAt)}{row.rejected && <span className="block text-xs text-danger">Rejected</span>}</td>
              <td className="p-2">{time(row.checkOutAt)}</td>
              <td className="p-2">{row.hoursReported === null ? "—" : `${row.hoursReported} h`}</td>
              <td className="p-2">{row.overtimeMinutes === null ? "—" : `${Math.floor(row.overtimeMinutes / 60)}h ${row.overtimeMinutes % 60}m`}</td>
              <td className="p-2"><div className="flex flex-wrap gap-1">{row.statuses.length ? row.statuses.map((status) => <span key={status} className={`rounded-full px-2 py-1 text-xs font-medium ${colors[status]}`}>{status}</span>) : "—"}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.rows.length === 0 && <p className="mt-3 text-sm text-muted">No active employees for this date.</p>}
    </div>
  );
}

export default function AttendanceSummary({ timeZone }: { timeZone: string }) {
  const [day, setDay] = useState("");
  return (
    <Card>
      <h2 className="text-lg font-semibold">Attendance and timesheets</h2>
      <p className="mt-1 text-sm text-muted">Clock records and reported hours are unverified. Statuses use approved leave, public holidays and the current company schedule, including for past dates. Overtime excludes no breaks. Absence means no non-rejected clock-in on a past workday, not verified absence.</p>
      <label className="mt-4 block text-sm">Date<input className="field mt-1 max-w-xs" type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>
      {day ? <DaySummary day={day} timeZone={timeZone} /> : <p className="mt-4 text-sm text-muted">Choose a date to view the summary.</p>}
    </Card>
  );
}
