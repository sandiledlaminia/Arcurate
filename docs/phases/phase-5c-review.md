# Code review before phase 6

On 24 December 2026 all the code on this branch was reviewed for bugs and slow
spots. It found 12 bugs. Eleven are fixed, and one needs a decision.

## Fixed

Paths are inside `apps/web`.

| Problem | Fix | File |
| --- | --- | --- |
| Someone starting in February was paid for December and January | Payroll leaves out people who start after the month | `server/payroll/payroll.ts` |
| A future month could be finalised by mistake, for good | It can only be previewed | `domain/payroll/run.ts` |
| A finished month showed new figures that did not match its payslips | It shows the saved figures | `server/payroll/payroll.ts` |
| After HR changed a work email, a second login could read the same payslips | One login for each employee, enforced by the database | `server/auth/link-account.ts`, `server/db/migrations/0004_one_login_per_employee.sql` |
| After HR changed a work email, the employee could not clock in | The email is no longer compared | `server/attendance/attendance.ts` |
| Payroll users saw errors on the dashboard and calendar | The app no longer asks for leave they may not see | `hooks/useCalendarAgenda.ts`, `components/CalendarAgendaSidebar.tsx`, `app/dashboard/page.tsx` |
| The menu showed pages that a role cannot open | They are hidden | `app/dashboard/layout.tsx` |
| Corrections were lost when a photo failed to upload | The saved fields are locked, and closing the form finishes without a photo | `app/dashboard/employees/page.tsx` |
| The logo could be missing from a PDF | The PDF asks for a new copy of the logo | `lib/payroll/downloadPayslip.ts` |
| A sign-up that failed halfway could never be finished | Signing up again with the same password carries on | `app/signup/page.tsx` |
| A clock-in could be lost the day after a dropped connection | Each day gets its own request ID | `app/portal/attendance/page.tsx` |
| The attendance summary disappeared when the holiday website was down | It still shows, and nobody is marked absent or late | `server/attendance/summary.ts`, `domain/attendance/summary.ts`, `components/AttendanceSummary.tsx` |

Two rows, the dashboard and the menu, are one finding.

## Faster

The PDF library is large and loaded with every payslip page. It now loads only when
someone downloads a PDF. The database indexes and the packages in use were also
checked, and nothing needed changing.

## Still open

- **People who leave** get no last payslip if they are deactivated before payroll is
  finalised. This needs a leaving date.
- **An employee who loses their old email account** cannot activate again with a new
  one. They must log in with the first email.
- **The logo in PDFs** was tested with the storage on your computer. Test it once with
  R2 when the app is online.

## Try it yourself

Run `npm run db:migrate` first, because the database changed.

1. As `payroll@sibane.example.test`, open the dashboard. There is no error, and no
   Leave or Attendance in the menu.
2. Open Payroll and choose a month in the future. It can only be previewed.
3. As `owner@sibane.example.test`, add an employee who starts next month. They are
   not in this month's payroll.
