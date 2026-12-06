"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { attendanceDay } from "@/lib/attendance";
import { db } from "@/lib/firebase";
import { monthGrid, monthOf, shiftMonth } from "@/lib/timesheet-calendar";
import { Card } from "@/components/ui";

type Person = { id: string; name: string; active: boolean };

export default function TimesheetMatrix({
  tenantId, selectedDay, onSelectDay,
}: {
  tenantId: string;
  selectedDay: string;
  onSelectDay: (day: string) => void;
}) {
  const [month, setMonth] = useState(() => monthOf(selectedDay || attendanceDay(new Date())));
  const [people, setPeople] = useState<Person[] | null>(null);
  const [loaded, setLoaded] = useState<{ month: string; hours: Map<string, number> } | null>(null);
  const hoursByKey = loaded && loaded.month === month ? loaded.hours : null;
  const [error, setError] = useState("");

  useEffect(() => {
    const tenant = doc(db, "tenants", tenantId);
    const stops = [
      onSnapshot(collection(tenant, "employees"),
        (snapshot) => setPeople(snapshot.docs.map((item) => ({
          id: item.id, name: String(item.data().fullName ?? item.id), active: item.data().status === "active",
        })).sort((a, b) => a.name.localeCompare(b.name))),
        (err) => setError(`Could not load employees: ${err.message}`)),
    ];
    stops.push(onSnapshot(
      query(collection(tenant, "timesheets"), where("day", ">=", `${month}-01`), where("day", "<=", `${month}-31`)),
      (snapshot) => {
        setLoaded({ month, hours: new Map(snapshot.docs.map((item) => [`${item.data().employeeId}|${item.data().day}`, Number(item.data().hours)])) });
        setError("");
      },
      (err) => setError(`Could not load timesheets: ${err.message}`)));
    return () => stops.forEach((stop) => stop());
  }, [tenantId, month]);

  const days = useMemo(() => monthGrid(month).filter((cell) => cell.inMonth).map((cell) => cell.day), [month]);
  const today = attendanceDay(new Date());
  const rows = useMemo(() => {
    if (!people || !hoursByKey) return null;
    const withSheets = new Set([...hoursByKey.keys()].map((key) => key.split("|")[0]));
    const visible = people.filter((person) => person.active || withSheets.has(person.id));
    return visible.map((person) => ({
      ...person,
      count: days.filter((day) => hoursByKey.has(`${person.id}|${day}`)).length,
    }));
  }, [people, hoursByKey, days]);

  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const shown = rows;
  const focusDay = [selectedDay, today].find((value) => value && monthOf(value) === month) ?? "";
  const missingForDay = focusDay ? rows?.filter((row) => row.active && !hoursByKey?.has(`${row.id}|${focusDay}`)) : undefined;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Timesheet submissions</h2>
          <p className="mt-1 text-sm text-muted">Green means a timesheet was submitted. Select a day to see its details below.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous month" className="flex h-8 w-8 items-center justify-center border border-line hover-tint" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
          <span aria-live="polite" className="min-w-32 text-center text-sm font-semibold">{label}</span>
          <button type="button" aria-label="Next month" className="flex h-8 w-8 items-center justify-center border border-line hover-tint" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
        </div>
      </div>
      {missingForDay && (
        <section aria-label={`Not submitted for ${focusDay}`} className="mt-4 border border-line p-3">
          <h3 className="text-sm font-semibold text-red-700">Not submitted for {focusDay} ({missingForDay.length})</h3>
          {missingForDay.length === 0 ? <p className="mt-2 text-sm text-muted">Everyone has submitted.</p>
            : <ul className="mt-2 flex flex-wrap gap-2 text-sm">{missingForDay.map((row) => <li key={row.id} className="bg-red-100 px-2 py-1 text-red-800">{row.name}</li>)}</ul>}
        </section>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      {!error && !shown && <p className="mt-3 text-sm text-muted">Loading timesheets…</p>}
      {shown && shown.length === 0 && <p className="mt-3 text-sm text-muted">No employees found.</p>}
      {shown && shown.length > 0 && (
        <div className="mt-3 max-h-[28rem] overflow-auto">
          <table className="border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-20 min-w-40 border-b border-line bg-surface p-2 text-left text-sm">Employee</th>
                <th className="sticky top-0 z-10 border-b border-line bg-surface p-2 text-sm">Days</th>
                {days.map((day) => (
                  <th key={day} className={`sticky top-0 z-10 border-b border-line bg-surface px-0.5 py-2 font-medium ${day === selectedDay ? "underline" : ""}`}>{Number(day.slice(8))}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id}>
                  <td className="sticky left-0 z-10 border-b border-line bg-surface p-2 text-sm font-medium">
                    {row.name}{!row.active && <span className="block text-xs font-normal text-muted">Inactive</span>}
                  </td>
                  <td className="border-b border-line p-2 text-center text-sm">{row.count}</td>
                  {days.map((day) => {
                    const hours = hoursByKey?.get(`${row.id}|${day}`);
                    return (
                      <td key={day} className="border-b border-line p-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectDay(day)}
                          title={hours === undefined ? `${row.name}, ${day}: no timesheet` : `${row.name}, ${day}: ${hours} hours`}
                          aria-label={`${row.name}, ${day}, ${hours === undefined ? "no timesheet" : `${hours} hours submitted`}`}
                          className={`h-7 w-7 border ${hours === undefined ? "border-line hover-tint" : "border-green-700 bg-green-600 font-semibold text-white"} ${day === selectedDay ? "ring-2 ring-offset-1" : ""}`}
                        >
                          {hours === undefined ? "" : hours}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
