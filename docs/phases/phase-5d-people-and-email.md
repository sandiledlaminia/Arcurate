# Before phase 6: leaving, raises, email and passwords

Four things every company needs, added on 24 December 2026.

## What you can do now

**When someone leaves.** On the Employees page, choose **Employee is leaving** and enter
their last working day. They get a payslip for that month and none after it. Portal
access ends the next day, or at once if you tick the box.

**When pay or a job changes.** Choose **Manage salary and pay items**. Enter the date,
job title and new salary. The old values stay in the history. To correct a mistake,
save again with the same date.

**Emails.** The app emails team invitations and employee activation links. If an email
cannot be sent, the link can still be copied.

**Forgotten passwords.** The login page has a **Forgot your password?** link. It gives
the same answer for every email, so nobody can use it to find out who has a login.

## Rules to know

- Payroll uses the salary in force on the **last day** of the month, for the whole
  month. A raise on 20 December changes all of December.
- A backdated raise changes months that are not finalised. It does not work out
  back pay for finished ones. Add that as an allowance.
- Someone who starts or leaves during a month is shown with a **full month's pay**. The
  payroll page names them, so you can add a deduction for the days they did not
  work. Ask your payroll practitioner how those days should be counted.

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `domain/employees/employment.ts` | Decides who is paid, who has left, and who worked part of a month | Payroll, sign-in and the employee list must agree |
| `domain/email/emails.ts` | The words in each email | Typed names are made safe here |
| `server/email/email.ts` | Counts, limits and sends | Another email service can replace Resend |
| `server/email/resend.ts` | Talks to Resend | The only file that knows how Resend works |
| `server/employees/activation-email.ts` | Prepares an employee's activation email | |
| `app/api/v1/employees/[id]/terms`, `app/api/v1/employees/[id]/activation-email` | The new routes. See the [API guide](../API.md#employees) | |
| `components/JobAndSalary.tsx`, `components/LeavingControls.tsx` | The new forms | |
| `app/forgot-password/page.tsx` | Asks Firebase to email a reset link | |
| `server/db/migrations/0005_people_and_email.sql` | Adds the leaving date, corrections to the salary history, and the list of sent emails | |
| `domain/employees/employment.test.ts`, `domain/email/emails.test.ts`, `server/email/resend.test.ts`, `tests/people.db.test.ts` | Test all of it, including what must be refused | |

## Files changed

| File | Change |
| --- | --- |
| `server/db/schema.ts` | Describes the new table and columns |
| `domain/employees/employee.ts`, `domain/employees/terms.ts`, `server/employees/employees.ts` | Leaving dates, and adding and listing job and salary changes |
| `server/payroll/payroll.ts`, `domain/payroll/run.ts` | Pay leavers for their last month, and name part-month people |
| `server/auth/load-actor.ts` | Ends access after the last working day |
| `server/attendance/summary.ts` | Shows leavers for the days they still worked |
| `server/config.ts`, `.env.example` | Three email settings, needed only by the live app |
| `server/team/team.ts`, `app/api/v1/team/invitations`, `app/dashboard/team` | Email the invitation |
| `app/dashboard/employees`, `app/dashboard/employees/[empId]`, `app/dashboard/payroll` | Use the new forms and messages |
| `app/login`, `app/attend`, `components/AccountActivation.tsx` | Link to the forgotten password page |
| The tests beside these files | Cover the changes |

## Try it yourself

Run `npm run db:migrate` first, because the database changed. You need no new settings.

1. As `owner@sibane.example.test`, open **Employees**, choose someone and open **Manage
   salary and pay items**. Give them a raise.
2. Go back and choose **Employee is leaving**. Pick a day this month, then open
   Payroll and read the message about them.
3. Invite someone on the **Team** page. The email appears in the window running
   `npm run dev`.
4. Log out and choose **Forgot your password?** The link appears in the window running
   `npm run emulators`.
