"use client";

import { CheckRow, Loaded, SettingsGroup } from "@/components/settings/SettingsGroup";
import { Field } from "@/components/ui";
import type { AttendanceSettings, CalendarSettings, LeaveTypeSettings, NotificationSettings } from "@/domain/companies/settings";
import type { SettingsForm } from "@/hooks/useApi";

// The hours are typed text while editing, so the field can be cleared.
export type ScheduleDraft = Omit<AttendanceSettings, "dailyHours"> & { dailyHours: string };

const NO_SCHEDULE: ScheduleDraft = { startTime: "08:00", workdays: [1, 2, 3, 4, 5], dailyHours: "8" };

export function scheduleToDraft(saved: AttendanceSettings | null): ScheduleDraft {
  return saved ? { ...saved, dailyHours: String(saved.dailyHours) } : NO_SCHEDULE;
}

const DAYS = [
  { index: 1, name: "Mon" }, { index: 2, name: "Tue" }, { index: 3, name: "Wed" }, { index: 4, name: "Thu" },
  { index: 5, name: "Fri" }, { index: 6, name: "Sat" }, { index: 0, name: "Sun" },
];

export default function TimeTab({ timeZone, reviewer, schedule, leaveTypes, calendar, notifications }: {
  timeZone: string;
  reviewer: boolean; // the owner and HR, who look after attendance and leave
  schedule: SettingsForm<ScheduleDraft>;
  leaveTypes: SettingsForm<LeaveTypeSettings>;
  calendar: SettingsForm<CalendarSettings>;
  notifications: SettingsForm<NotificationSettings>;
}) {
  return (
    <>
      {reviewer && (
        <SettingsGroup title="Working hours" description={`Times are in ${timeZone}. Time worked beyond the daily hours counts as overtime. Breaks are not taken off.`}>
          <Loaded form={schedule}>
            {(value) => (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Workday starts">
                    <input type="time" required className="field" value={value.startTime} onChange={(event) => schedule.edit({ ...value, startTime: event.target.value })} />
                  </Field>
                  <Field label="Daily hours before overtime">
                    <input type="number" min="0.01" max="24" step="0.01" required className="field" value={value.dailyHours} onChange={(event) => schedule.edit({ ...value, dailyHours: event.target.value })} />
                  </Field>
                </div>
                <fieldset>
                  <legend className="field-label">Working days</legend>
                  <div className="flex flex-wrap gap-2">
                    {DAYS.map(({ index, name }) => (
                      <label key={index} className="flex cursor-pointer items-center gap-2 border border-line px-3 py-2 text-sm">
                        <input
                          type="checkbox"
                          checked={value.workdays.includes(index)}
                          onChange={(event) => {
                            const others = value.workdays.filter((day) => day !== index);
                            schedule.edit({ ...value, workdays: (event.target.checked ? [...others, index] : others).sort((a, b) => a - b) });
                          }}
                        />
                        {name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
          </Loaded>
        </SettingsGroup>
      )}

      {reviewer && (
        <SettingsGroup title="Leave" description="Which kinds of leave employees can ask for. Annual leave is always on.">
          <Loaded form={leaveTypes}>
            {(value) => (
              <>
                <CheckRow label="Sick leave" checked={value.sickEnabled} onChange={(sickEnabled) => leaveTypes.edit({ ...value, sickEnabled })} />
                <CheckRow label="Other leave" checked={value.otherEnabled} onChange={(otherEnabled) => leaveTypes.edit({ ...value, otherEnabled })} />
              </>
            )}
          </Loaded>
          <Loaded form={notifications}>
            {(value) => (
              <CheckRow
                label="Notify the owner and HR about new leave requests"
                hint="Shows a number on the bell inside the app."
                checked={value.inAppLeaveRequests}
                onChange={(inAppLeaveRequests) => notifications.edit({ inAppLeaveRequests })}
              />
            )}
          </Loaded>
        </SettingsGroup>
      )}

      <SettingsGroup title="Calendar" description="How the calendar and the monthly overview count days.">
        <Loaded form={calendar}>
          {(value) => (
            <>
              <Field label="First day of the week">
                <select className="field sm:max-w-sm" value={value.weekStartsOn} onChange={(event) => calendar.edit({ ...value, weekStartsOn: event.target.value === "0" ? 0 : 1 })}>
                  <option value={1}>Monday</option>
                  <option value={0}>Sunday</option>
                </select>
              </Field>
              <CheckRow
                label="Include weekends in leave-day totals"
                hint="Changes the totals in the monthly overview, not leave approvals."
                checked={value.includeWeekendsInLeaveDayCount}
                onChange={(includeWeekendsInLeaveDayCount) => calendar.edit({ ...value, includeWeekendsInLeaveDayCount })}
              />
            </>
          )}
        </Loaded>
      </SettingsGroup>
    </>
  );
}
