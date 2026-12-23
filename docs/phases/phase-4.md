# Phase 4: leave, calendar, attendance and timesheets

These screens now use the API and PostgreSQL. No web screen reads from Firestore
any more. In the browser, Firebase is only used for signing in.

## How screens stay up to date

Firestore used to push each change to the screen. Now a screen asks again:

- when you open it, or come back to its browser tab
- after you save something on it
- every 60 seconds, for leave requests and the notification bell only

The 60-second check pauses while the tab is hidden.

## How a clock-in works

1. The phone or browser makes a random ID for the tap and sends it.
2. The server finds the employee from the sign-in, never from the request.
3. It locks that employee's row, so two taps at once wait for each other.
4. If it has seen the ID before, it repeats its first answer. A retry after a
   dropped connection is therefore never counted twice.
5. Otherwise it works out the day in the company's time zone and saves the time.

Checking out sets the record back to "pending", so HR reviews the full day.

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `domain/leave/leave.ts` | Rules for a leave request and which types are allowed | One set of rules, checked by the server |
| `domain/calendar/events.ts` | Rules for a company event | Same |
| `domain/attendance/clock.ts` | Decides check-in, check-out, duplicate or complete, and the local day | Replaces code fixed to Johannesburg time |
| `server/leave/leave.ts` | Lists, creates and reviews leave, and keeps each reviewer's "read" marks | The database work for leave |
| `server/calendar/events.ts` | Lists and creates events | The database work for the calendar |
| `server/calendar/holidays.ts` | Fetches and checks public holidays | Moved from the old route, so three places can share it |
| `server/attendance/attendance.ts` | Tags, clocking, reviews and timesheets | The database work for attendance |
| `server/attendance/summary.ts` | Works out everyone's day | It used to be done in the browser, which had to download every employee |
| `app/api/v1/leave-requests`, `leave-notifications`, `calendar-events`, `holidays`, `attendance`, `me/leave-requests`, `me/attendance`, `me/timesheets` | The routes. See the [API guide](../API.md) | |
| `domain/leave/leave.test.ts` | Tests the leave rules | |
| `tests/leave-and-attendance.db.test.ts` | Tests every new route for each role, for other companies, and for taps and reviews at the same moment | |

## Files changed

| File | Change |
| --- | --- |
| `app/dashboard/leave`, `calendar`, `attendance`, `notifications`, `app/portal/leave`, `app/portal/attendance`, `app/attend` | Use the API |
| `app/dashboard/page.tsx`, `app/portal/page.tsx`, `app/dashboard/layout.tsx` | Call the simpler hooks below |
| `components/AttendanceSummary.tsx` | Only shows the summary. The server calculates it |
| `components/LeaveRequestNotification.tsx`, `NotificationList.tsx` | Read the "read" mark from each notification |
| `components/NotificationSettings.tsx` | Shows or hides the bell straight after saving |
| `components/AttendanceSettings.tsx` | Shows the company's time zone |
| `components/CalendarAgendaSidebar.tsx`, `lib/calendar.ts` | Share their types with the API |
| `hooks/useApi.ts` | Adds the 60-second check, and can refresh a group of paths |
| `hooks/useCalendarAgenda.ts`, `useHolidayEvents.ts`, `useLeaveNotifications.ts` | Load from the API instead of Firestore |
| `domain/attendance/summary.ts`, `timesheet.ts`, `domain/leave/notifications.ts` | Moved from `lib`. The summary now needs a time zone |
| `domain/countries/countries.ts` | Says which holiday website each country uses |
| `domain/errors.ts`, `server/api/errors.ts` | Add an "unavailable" error, for when another website is down |
| `server/api/route.ts` | A route can do slow work after its database work has ended |
| `server/api/params.ts` | Checks that a day is valid |
| `lib/firebase.ts` | No longer connects to Firestore or Firebase Storage |
| `lib/leave-attachments.ts` | Only checks the file. Uploads return in phase 5 |
| `lib/attendance.ts`, `app/api/holidays/route.ts` | Small wrappers, kept for the old mobile app until phase 8 |

Removed: `lib/leave-types.ts`, because the server has the same rules.

## Not included

- **Leave documents.** If you add one, the page says uploads are not available
  and does not send the request. They return in phase 5.
- **Old door tags.** Companies and tags have new IDs, so a tag written for the
  old app must be written again with the new link.
- **The payroll role still sees an error on the calendar** where leave would be.
  It may not read leave. This was so before, and is bug 3 in the
  [plan](../MIGRATION-PLAN.md#13-bugs-found-not-fixed-here).
- **Leave balances** are still not tracked, as the page says.

## Try it yourself

Follow [local setup](../LOCAL-SETUP.md). Use two different browsers, or one
normal and one private window.

1. As `employee@sibane.example.test`, open Leave requests and send a request.
2. As `hr@sibane.example.test`, open Leave & Day Offs. The request appears within
   a minute, or as soon as you click back into the window. Approve it.
3. As the employee, open Attendance. Clock in, and save some hours.
4. As HR, open Attendance and choose today's date.
5. As HR, copy the "Front door" link. Open it as the employee, as a phone would
   after a tap.

## Linear

| Issue | State after this phase |
| --- | --- |
| SAN-148 | Done, except leave documents, which move with file storage in phase 5 (SAN-62) |
