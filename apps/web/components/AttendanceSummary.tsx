"use client";

import { useState } from "react";
import Link from "next/link";
import { localTime } from "@/domain/attendance/clock";
import type { AttendanceDaySummary, AttendanceStatus, AttendanceSummaryRow } from "@/domain/attendance/summary";
import { Avatar, Card, CardHeader } from "@/components/ui";
import { useApiQuery } from "@/hooks/useApi";
import { useTodayDateKey } from "@/hooks/useCalendarAgenda";
import { errorMessage } from "@/lib/api";
import { formatCalendarDate } from "@/lib/calendar";

const colors: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-800",
  absent: "bg-red-100 text-red-800",
  "on leave": "bg-blue-100 text-blue-800",
  off: "bg-slate-100 text-slate-700",
  sick: "bg-violet-100 text-violet-800",
  late: "bg-amber-100 text-amber-800",
};

export function AttendanceStatusBadges({ row }: { row: AttendanceSummaryRow }) {
  if (row.statuses.length === 0) return <span className="text-muted">–</span>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {row.statuses.map((status) => (
        <span key={status} className={`rounded-full px-2 py-0.5 text-xs font-medium first-letter:uppercase ${colors[status]}`}>{status}</span>
      ))}
    </span>
  );
}

function DaySummary({ day, timeZone }: { day: string; timeZone: string }) {
  const { data, error } = useApiQuery<AttendanceDaySummary>(`/attendance/summary/${day}`);

  if (error) return <p role="alert" className="px-5 py-4 text-sm text-danger">Could not load attendance: {errorMessage(error, "unknown error")}</p>;
  if (!data) return <p className="px-5 py-4 text-sm text-muted">Loading attendance…</p>;
  if (data.missing) {
    const schedule = data.missing === "schedule";
    return (
      <p className="px-5 py-4 text-sm text-muted">
        First <Link className="underline" href={`/dashboard/settings?tab=${schedule ? "time" : "company"}`}>set {schedule ? "the working hours" : "your country"}</Link>, so late arrivals, absences and overtime can be worked out.
      </p>
    );
  }
  if (data.rows.length === 0) return <p className="px-5 py-4 text-sm text-muted">No active employees on this day.</p>;
  const time = (value: string | null) => value ? localTime(new Date(value), timeZone) : "–";

  return (
    <>
      {data.holidaysUnknown && <p role="status" className="px-5 pt-3 text-sm text-danger">Public holidays could not be checked, so nobody is marked absent or late. Try again later.</p>}
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Employee</th><th>Clock in</th><th>Clock out</th><th>Hours reported</th><th>Overtime</th><th>Status</th></tr></thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.employeeId}>
                <td><span className="flex items-center gap-3 font-medium"><Avatar name={row.fullName} photoUrl={row.photoUrl ?? undefined} />{row.fullName}</span></td>
                <td>{time(row.checkInAt)}{row.rejected && <span className="block text-xs text-danger">Rejected</span>}</td>
                <td>{time(row.checkOutAt)}</td>
                <td>{row.hoursReported === null ? "–" : `${row.hoursReported} h`}</td>
                <td>{row.overtimeMinutes ? `${Math.floor(row.overtimeMinutes / 60)}h ${row.overtimeMinutes % 60}m` : "–"}</td>
                <td><AttendanceStatusBadges row={row} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// Opens on today, because that is what people look for first.
export default function AttendanceSummary({ timeZone }: { timeZone: string }) {
  const today = useTodayDateKey(timeZone);
  const [chosenDay, setDay] = useState("");
  const day = chosenDay || today;
  return (
    <Card flush>
      <CardHeader title={day ? `${day === today ? "Today, " : ""}${formatCalendarDate(day, { weekday: "long", day: "numeric", month: "long" })}` : "Today"}>
        <input aria-label="Choose a day" className="field !w-44" type="date" max={today || undefined} value={day} onChange={(event) => setDay(event.target.value)} />
      </CardHeader>
      {day && <DaySummary day={day} timeZone={timeZone} />}
      <details className="border-t border-line px-5 py-3 text-sm text-muted">
        <summary className="cursor-pointer">How these are worked out</summary>
        <p className="mt-2 max-w-4xl">
          Clock times and reported hours are not verified. Statuses use approved leave, public holidays and today&apos;s
          working hours in Settings, also for past days. Breaks are not taken off overtime. &quot;Absent&quot; means nobody
          clocked in on a past working day. Times are in {timeZone}.
        </p>
      </details>
    </Card>
  );
}
