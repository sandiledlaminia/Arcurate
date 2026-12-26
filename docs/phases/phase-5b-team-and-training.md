# Before phase 6: the team page and the training company

Two things you asked for on 24 December 2026.

## The team page

The owner opens **Team** to invite people as HR or payroll, change their role or
remove them.

1. The owner enters an email and a role, and the app emails the link. The
   owner can also copy it.
2. The person opens the link, creates a login and confirms their email.
3. The server looks for an open invitation for that confirmed email. The company
   and role come from the invitation, never from the link. If the link reaches the
   wrong person, it does nothing.

**What the database itself refuses,** even if the app has a mistake:

- making anyone an owner
- changing or removing the owner
- showing one company's team to another

Someone who is removed loses access with their next click. Their past work stays
on record. Invite them again to bring them back.

### Employees on the team (added 2026-12-26)

An employee can also be HR or Payroll, with the same login.

1. The employee activates their portal first, from the link on the Employees page.
2. On **Team**, choose "One of our employees", then the person and the role. It
   works at once. No invitation email is sent, so tell them yourself.
3. They now open the company dashboard. **My portal**, at the bottom of the menu,
   takes them to their own payslips and leave. **Company dashboard** takes them back.
4. **Remove** takes away the role only. They keep their portal.

| | Owner | HR | Payroll |
| --- | --- | --- | --- |
| Open the Team page | Yes | Yes | No |
| Give the HR role | Yes | Yes | No |
| Give the Payroll role | Yes | No | No |
| Change a role, or remove someone | Yes | No | No |
| Mark a team member as having left | Yes | No | No |

- Nobody can review their own leave or clock records. Someone else must do it.
- Nobody can change their own salary, allowances or deductions.
- When an employee leaves the company, their team role stops working too.
- An outsider is still invited by email. An employee's email is refused there,
  because joining that way would leave them without a portal.

## The training company

Eswatini's rates are still a draft, so the live app refuses to finalise payroll.
You need to show clients the whole journey before then. A company marked as
training may finalise, and:

- a yellow banner on every page says to use made-up people only
- every payslip says "TRAINING ONLY", on the screen and in the PDF
- that label is saved with the payslip and can never be changed

There is no button for this, and the app's database user is not allowed to do it.
Only you can, with `npm run company:training`. It is refused for a company that
has already finalised payroll, and it cannot be undone.

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `domain/team/team.ts` | The roles that can be given, and how long an invitation lasts | One set of rules for the browser and the server |
| `server/team/team.ts` | Lists, invites, joins, changes and removes | All the team's database work in one place |
| `app/api/v1/team` and the routes below it, `app/api/v1/invitation` | The web addresses the screens call. See the [API guide](../API.md#team) | |
| `app/dashboard/team/page.tsx` | The Team page | |
| `app/join/page.tsx` | The page an invitation link opens | |
| `components/AccountActivation.tsx` | The "create a login and confirm your email" form | Moved out of the employee activation page, so both pages share it |
| `components/TrainingBanner.tsx` | The yellow banner | |
| `server/db/training.ts`, `server/db/scripts/training.ts` | Marks a company as training | |
| `server/db/migrations/0002_team.sql` | Adds invitations, and the database's own rules about them | |
| `server/db/migrations/0003_training.sql` | Adds the training mark | |
| `tests/team.db.test.ts`, `tests/training.db.test.ts` | Test both against a real database, including everything that must be refused | |

## Files changed

| File | Change |
| --- | --- |
| `server/db/schema.ts` | Describes the new table and columns |
| `domain/permissions/permissions.ts` and its test | `team.manage`, for the owner only |
| `server/auth/load-actor.ts`, `app/login/page.tsx` | Refuse someone who was removed, and tell them why |
| `server/auth/link-account.ts` | Shares its "already has a company" check |
| `app/activate/page.tsx` | Uses the shared form. It works as before |
| `app/dashboard/layout.tsx` | The Team link, for the owner only, and the banner |
| `components/EmployeePortalLayout.tsx` | The banner |
| `app/dashboard/settings/page.tsx` | Shows the company ID to the owner |
| `domain/payroll/run.ts`, `server/payroll/payroll.ts`, `server/companies/settings.ts` | Let a training company finalise with draft rates |
| `domain/payroll/pack.ts` and its test | The training label, and one place for the payslip warnings |
| `app/dashboard/payroll/[period]/[empId]`, `app/portal/payslips`, `lib/payroll/downloadPayslip.ts` | Show the training warning |
| `domain/companies/me.ts`, `app/api/v1/me` | Tell the screens whether this is a training company |
| `tests/schema.db.test.ts`, `tests/company-separation.db.test.ts` | Expect the new table and the new rule about roles |
| `package.json` | Adds `company:training` |

## Limits

- **One email, one role.** An HR person who also wants to see their own payslips in
  the employee portal needs a second email.
- **One owner per company,** who cannot be changed yet.

## Try it yourself

Run `npm run db:migrate` first, because the database changed. Then, with
`npm run emulators` and `npm run dev` running:

1. As `owner@sibane.example.test`, open **Team** and invite
   `new-hr@sibane.example.test` as HR. Copy the link.
2. Open the link in a private window and create a login.
3. No real email is sent on your computer. Open the verification link printed in
   the `npm run emulators` window, then select "I verified my email".
4. You are now in the dashboard as HR, without a Team link.
5. As the owner, remove that person. Their next click is refused.

For the training company, sign up as a new company, copy its ID from Settings and
run `npm run company:training -- <company ID>`. Refresh the page to see the banner,
then finalise a month and open the payslip.

## Linear

No issue covers this work yet.
