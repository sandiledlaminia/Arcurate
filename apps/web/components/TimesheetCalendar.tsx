"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthGrid, monthOf, shiftMonth } from "@/lib/timesheet-calendar";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
}

export default function TimesheetCalendar({
  submitted, selected, onSelect,
}: {
  submitted: ReadonlySet<string>;
  selected: string;
  onSelect: (day: string) => void;
}) {
  const [month, setMonth] = useState(() => monthOf(selected || today()));
  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const submittedInMonth = monthGrid(month).filter((cell) => cell.inMonth && submitted.has(cell.day)).length;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="Previous month" className="flex h-8 w-8 items-center justify-center border border-line hover-tint" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
        <h3 aria-live="polite" className="text-sm font-semibold">{label} · {submittedInMonth} submitted</h3>
        <button type="button" aria-label="Next month" className="flex h-8 w-8 items-center justify-center border border-line hover-tint" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {weekdays.map((name) => <span key={name}>{name}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {monthGrid(month).map((cell) => {
          const done = submitted.has(cell.day);
          const dayNumber = Number(cell.day.slice(8));
          return (
            <button
              key={cell.day}
              type="button"
              onClick={() => onSelect(cell.day)}
              aria-label={`${cell.day}${done ? ", timesheet submitted" : ""}`}
              aria-pressed={cell.day === selected}
              className={`h-9 border text-sm ${done ? "border-green-700 bg-green-600 font-semibold text-white" : "border-line hover-tint"} ${cell.inMonth ? "" : "opacity-40"} ${cell.day === selected ? "ring-2 ring-offset-1" : ""}`}
            >
              {dayNumber}
            </button>
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted"><span aria-hidden="true" className="inline-block h-3 w-3 bg-green-600" />Timesheet submitted</p>
    </div>
  );
}
