# Migration plan: Firestore to PostgreSQL

- **Status:** phase 5 complete. See [phase 1](phases/phase-1.md), [phase 2](phases/phase-2.md), [phase 3](phases/phase-3.md), [phase 4](phases/phase-4.md), [phase 5](phases/phase-5.md), [local setup](LOCAL-SETUP.md) and the [API guide](API.md)
- **Date:** 2026-12-23
- **Branch:** `postgres-migration`
- **Decision record:** [0001-postgresql.md](decisions/0001-postgresql.md)

This plan was written from the code, not the guides. Where they disagree, the
code won.

## Contents

1. [Questions that need your answer](#1-questions-that-need-your-answer)
2. [How a request will work](#2-how-a-request-will-work)
3. [Folder layout](#3-folder-layout)
4. [Table design](#4-table-design)
5. [Firestore to PostgreSQL map](#5-firestore-to-postgresql-map)
6. [Country packs and rates](#6-country-packs-and-rates)
7. [API routes](#7-api-routes)
8. [Permission map](#8-permission-map)
9. [Behaviour that will change](#9-behaviour-that-will-change)
10. [Phases](#10-phases)
11. [Risks](#11-risks)
12. [Choices made without asking](#12-choices-made-without-asking)
13. [Bugs found, not fixed here](#13-bugs-found-not-fixed-here)
14. [Glossary](#14-glossary)

## 1. Questions that need your answer

Nothing here blocks phase 1. The "needed before" column says when each one does.

| # | Question | My recommendation | Needed before |
| --- | --- | --- | --- |
| Q1 | May companies edit tax and provident fund rates? | **Answered 2026-12-24: yes, every company may.** This differs from SAN-65. The preview names any value a company changed | Done |
| Q2 | May payroll be finalised while the country's rates are still a draft? | **Answered 2026-12-24:** payroll can be finalised once deductions, allowances and working days have been checked, so the page now asks for that. Payslips say "estimate". Live payroll still waits for a verified pack, as SAN-133 requires. A training company is the only exception, and its payslips say "TRAINING ONLY" | Done. Get the rates verified before going live |
| Q3 | What are the ENPF ceiling for 2027 and the PAYE start date? | **Answered 2026-12-24:** the ceiling is E4,600. The E460 is the total: E230 from the employee and E230 from the employer. The PAYE table starts on 1 July. The year, 2013, comes from the guide's 2013/14 label and needs confirming with ERS | Done |
| Q4 | Cloud Run and R2 both need a card. Are you happy to use one? | **Answered 2026-12-24 for R2: yes.** For Google Cloud, set a $5 budget alert. An alert warns you but does not stop charges | Google Cloud: phase 6 |
| Q5 | Which Firebase project should the demo use for sign-in? | **Answered 2026-12-24: there is no demo.** The only online app is the live one, with a training company in it for teaching clients. Phase 6 therefore prepares the live app, and must settle the Firebase project, backups and where data is kept | Phase 6 |
| Q6 | Is anything in live Firestore worth keeping, such as real companies, printed NFC tags or activated employees? | Assume no, because there are no clients. IDs will change, so existing NFC tags and activation links would stop working. | Phase 8 |
| Q7 | SAN-150 says old data is deleted and the Firestore rules deny everything. Your brief says do not delete live data. Which wins? | Your brief. I prepare the "deny everything" rules file and an export guide, and you decide whether to run them. | Phase 8 |
| Q8 | SAN-149 includes push notifications and offline reading, but neither exists today. Are they part of phase 7? | Treat both as separate features after the switch. | Phase 7 |

## 2. How a request will work

```text
Browser or phone
  │  Authorization: Bearer <Firebase ID token>
  ▼
/api/v1/... route          reads the input and checks its shape (Zod)
  ▼
Token check                Firebase Admin confirms the token is genuine
  ▼
Database transaction
  1. set app.user_uid      from the verified token
  2. read the membership   gives the company, role and employee
  3. set app.company_id    from the membership, never from the client
  4. check permission      role against the permission map
  5. business logic        plain TypeScript, no framework
  6. queries               row-level security filters by company
  ▼
JSON reply, or one standard error
```

**Why it is safe with connection pooling.** A pool shares database connections
between requests, so a leftover setting could leak from one company to the next.
We use `set_config(name, value, true)`. The `true` means the setting ends with
the transaction. Neon's pooler does not support ordinary session settings, so
this is required as well as safer.

**No slow work inside a transaction.** Calls to R2 or the holiday providers
happen before or after it, so they never hold a connection open.

**Token checks.** Every request checks the token's signature and expiry. Writes
also ask Firebase whether the session was revoked, as attendance does today.
Employee status is read from PostgreSQL every time, so deactivating someone
takes effect immediately.

### One error format

```json
{
  "error": {
    "code": "leave_type_disabled",
    "message": "This leave type is unavailable. Select an enabled leave type.",
    "fields": { "leaveType": "Not enabled for this company" },
    "requestId": "b1e6..."
  }
}
```

| Status | Meaning |
| --- | --- |
| 400 | The input is invalid |
| 401 | Not signed in, or the session has expired |
| 403 | Signed in, but not allowed |
| 404 | Not found. Also used for another company's records, so we never confirm they exist |
| 409 | Conflicts with current data, such as a request that was already reviewed |
| 500 | Our fault. Details go to the server log, never to the client |

## 3. Folder layout

All new code sits inside `apps/web`.

```text
apps/web/
  domain/            Business rules. No Next.js, Drizzle, Firebase or React.
    payroll/         The existing engine and its tests, moved here
    countries/       Country list and country packs (sz/ is the first)
    leave/ attendance/ calendar/ permissions/ money/
  server/            Talks to the outside world.
    db/              Drizzle tables, migrations, the company transaction helper
    auth/            Token check and membership lookup
    files/           File storage interface and the R2 version
    email/           Email interface, with a version that only writes to the log
    config.ts        Reads settings and refuses to start if one is missing
  app/api/v1/        Thin routes: check input, call the logic, reply
```

A lint rule will fail the build if `domain/` imports Next.js, Drizzle, Firebase
or React.

## 4. Table design

### Rules that apply to every table

- Every table has `company_id` (`companies` uses its own `id`).
- IDs are UUIDs. The attendance link format already accepts them.
- Row-level security is **enabled and forced**. The policy compares `company_id`
  with `app.company_id`. If that is not set, the query returns no rows.
- **Foreign keys include the company**, for example
  `(company_id, employee_id) → employees (company_id, id)`. PostgreSQL skips
  row-level security when it checks foreign keys. Without this, a row could
  point at another company's employee.
- Money is `bigint` in whole minor units, in columns ending `_minor`, with a
  three-letter currency code on the same row.
- Dates without a time use `date`. Moments use `timestamptz`.
- The app's database user cannot delete from any table. Today's Firestore rules
  allow no deletes either.

### Two database users

| User | Used by | Can do |
| --- | --- | --- |
| `arcurate_owner` | Migrations only | Owns the tables and changes their structure |
| `arcurate_app` | The running app and the seed script | Reads, inserts and updates only where granted. Owns nothing and cannot bypass row-level security |

> **Neon trap:** users created in the Neon console, CLI or API can bypass
> row-level security. `arcurate_app` must be created with SQL. A test will fail
> if the app's user owns tables or can bypass security.

There are therefore two connection strings: `DATABASE_URL` for the app and
`MIGRATION_DATABASE_URL` for migrations.

### Companies and people

| Table | Main columns | Notes |
| --- | --- | --- |
| `companies` | `id`, `name`, `owner_uid`, `status` (`setup`, `active`), `country_code`, `currency`, `time_zone`, `language`, `contact_email`, `contact_phone`, `address`, `logo_file_id`, `is_training`, `created_at` | Only a script run by you can set `is_training`. Sign-up asks only for a name, and the country comes at set-up. A check requires country, currency, time zone and language once `status` is `active`. |
| `memberships` | `company_id`, `firebase_uid`, `email`, `role` (`owner`, `payroll`, `hr`, `employee`), `employee_id`, `status` (`active`, `removed`), `changed_by`, `changed_at`, `created_at` | A trigger only allows changes to payroll and HR members, and never to owner. `firebase_uid` is unique, so one sign-in belongs to one company, as today. `employee_id` is unique, so an employee has one login. `employee_id` is required for `employee` and empty for other roles. |
| `team_invitations` | `id`, `company_id`, `email`, `role` (`payroll`, `hr`), `status` (`pending`, `accepted`, `cancelled`), `invited_by`, `expires_at`, `accepted_by`, `accepted_at`, `created_at` | One open invitation per email in each company. |
| `employees` | `id`, `company_id`, `full_name`, `email`, `id_number`, `start_date`, `leaving_date`, `status` (`active`, `inactive`), `date_of_birth`, `tax_number`, `paypoint`, `grade`, `cost_centre`, `photo_file_id`, `created_at` | Email is unique within a company, ignoring case. The five fields from `date_of_birth` to `cost_centre` are read by payroll today, but no form sets them. |
| `employment_terms` | `id`, `company_id`, `employee_id`, `valid_from`, `job_title`, `basic_salary_minor`, `currency`, `created_by` | Job and pay history. A new row is added instead of overwriting. If two rows start on the same day, the later one is a correction and wins. |
| `sent_emails` | `id`, `company_id`, `kind`, `recipient`, `sent_by`, `created_at` | Add-only. Keeps the daily email limits. |
| `pay_items` | `id`, `company_id`, `employee_id`, `name`, `kind`, `taxable`, `reduces_taxable`, `amount_minor`, `currency`, `created_at`, `ended_at` | Recurring allowances and deductions. Removing one sets `ended_at`. At most 30 current items per employee, as today. |

### Settings

One table per topic, one row per company, each with `updated_by` and
`updated_at`. A missing row means the current defaults apply.

| Table | Main columns |
| --- | --- |
| `appearance_settings` | `color`, `corners` |
| `calendar_settings` | `week_starts_on`, `include_weekends_in_leave_day_count`, `holiday_country_code` |
| `attendance_settings` | `start_time`, `workdays`, `daily_hours` |
| `notification_settings` | `in_app_leave_requests` |
| `leave_type_settings` | `sick_enabled`, `other_enabled` |
| `payroll_assumptions` | `company_id`, `valid_from`, `settings` (JSON, validated), `pack_id`, `created_by`, `created_at`. Rows are only added, so history is kept. See [Q1](#1-questions-that-need-your-answer). |

`holiday_country_code` is separate from the company's own country. The Settings
page can change or clear the holiday country today, and that must never change
which tax rules apply.

### Payroll

| Table | Main columns | Notes |
| --- | --- | --- |
| `pay_runs` | `id`, `company_id`, `period` (`YYYY-MM`), `status` (`finalized`), `country_code`, `currency`, `pack_id`, `pack_status`, `rates_label`, `calculation_settings` (JSON snapshot), `employee_count`, five totals, `created_by`, `created_at` | **Unique on `(company_id, period)`** |
| `payslips` | `id`, `company_id`, `pay_run_id`, `employee_id`, `period`, `currency`, the employee's details at the time, every calculated amount, `lines` (JSON snapshot), `rates_label`, `created_at` | Unique on `(company_id, pay_run_id, employee_id)` |

**How finalising works:**

1. The browser sends the period and a fingerprint of the preview it showed.
2. The server reads the employees and rates itself and calculates again.
3. If the figures differ from the preview, it replies 409 and asks for a review.
4. Otherwise it saves the run and all its payslips in one transaction.
5. If the run already exists, it saves nothing and returns the existing run. The
   unique rule makes this safe even for two clicks at the same moment.

**How finalised payroll is locked:**

- `arcurate_app` may only read and insert in these two tables.
- A trigger also refuses updates and deletes from any user, including the owner.
- Another trigger refuses a payslip unless its run was created in the same
  transaction, so nobody can add one to a finished run.

### Leave, calendar and attendance

| Table | Main columns | Notes |
| --- | --- | --- |
| `leave_requests` | `id`, `company_id`, `employee_id`, `employee_name`, `requested_by`, `leave_type`, `start_date`, `end_date`, `reason`, `status`, `attachment_file_id`, `reviewed_by`, `reviewed_at`, `created_at` | A review only succeeds while the status is `pending` |
| `leave_notification_reads` | `company_id`, `firebase_uid`, `leave_request_id`, `read_at` | One row per reviewer and request |
| `calendar_events` | `id`, `company_id`, `title`, `category`, `start_date`, `end_date`, `description`, `created_by`, `created_at` | Add only, as today |
| `attendance_tags` | `id`, `company_id`, `name`, `active`, `created_by`, `created_at` | Can be revoked, not reactivated |
| `attendance_records` | `id`, `company_id`, `employee_id`, `employee_name`, `firebase_uid`, `day`, and for both check-in and check-out: time, request ID, tag and source; `verification`, `review_status`, `reviewed_by`, `reviewed_at` | **Unique on `(company_id, employee_id, day)`** |
| `attendance_requests` | `company_id`, `firebase_uid`, `request_id`, `employee_id`, `tag_id`, `requested_action`, `action`, `day`, `created_at` | Makes retries safe. Unique on company, user and request ID |
| `timesheets` | `company_id`, `employee_id`, `day`, `hours` (two decimals, 0 to 24), `updated_by`, `updated_at` | Unique per employee and day |

Clock-in locks the employee's row first, so taps at the same moment are handled
one after another.

### Files

| Table | Main columns | Notes |
| --- | --- | --- |
| `files` | `id`, `company_id`, `purpose` (`profile_photo`, `company_logo`, `leave_attachment`), `employee_id`, `object_key`, `original_name`, `content_type`, `size_bytes`, `status` (`pending`, `ready`, `removed`), `uploaded_by`, `created_at` | Only details are stored here. The file itself is in R2 |

## 5. Firestore to PostgreSQL map

This covers every collection used in the web code, the mobile code and the rules.

| Firestore | PostgreSQL | What changes |
| --- | --- | --- |
| `users/{uid}` | `memberships` | Merged with `members` |
| `tenants/{id}` | `companies` | `setupRequired` becomes `status`; `logoUrl` becomes `logo_file_id` |
| `tenants/{id}/members/{uid}` | `memberships` | Same roles, plus `employee` |
| `.../members/{uid}/leaveNotificationReads/{requestId}` | `leave_notification_reads` | None |
| `tenants/{id}/employees/{id}` | `employees`, `employment_terms`, `pay_items` | Salary and job title move to `employment_terms`; the `payItems` list becomes rows |
| `tenants/{id}/settings/appearance` | `appearance_settings` | None |
| `tenants/{id}/settings/calendar` | `calendar_settings` | `countryCode` becomes `holiday_country_code`; set-up also sets the company's country |
| `tenants/{id}/settings/attendance` | `attendance_settings` | None |
| `tenants/{id}/settings/notifications` | `notification_settings` | None |
| `tenants/{id}/settings/leaveTypes` | `leave_type_settings` | None |
| `tenants/{id}/settings/payroll` | Country pack, plus `payroll_assumptions` | Rates come from the pack; a company's edits are kept with a start date |
| `tenants/{id}/leaveRequests/{id}` | `leave_requests`, `files` | Attachment details move to `files` |
| `tenants/{id}/calendarEvents/{id}` | `calendar_events` | None |
| `tenants/{id}/attendanceTags/{id}` | `attendance_tags` | New IDs, see [Q6](#1-questions-that-need-your-answer) |
| `tenants/{id}/attendance/{hash}` | `attendance_records` | The hashed ID is replaced by a unique rule |
| `tenants/{id}/attendanceRequests/{hash}` | `attendance_requests` | The hashed ID is replaced by a unique rule |
| `tenants/{id}/timesheets/{employeeId__day}` | `timesheets` | The joined ID is replaced by a unique rule |
| `tenants/{id}/payRuns/{period}` | `pay_runs` | The period is a column, not the ID |
| `.../payRuns/{period}/payslips/{empId}` | `payslips` | One table replaces the collection group query |
| Storage `employees/{id}/profile-photo` | R2 and `files` | Phase 5 |
| Storage `branding/logo` | R2 and `files` | Phase 5 |
| Storage `leave-attachments/{id}/attachment` | R2 and `files` | Phase 5 |

## 6. Country packs and rates

**Country list.** One file lists the 16 SADC countries, with each one's currency,
number of decimals, time zone, language and holiday provider. This lets any SADC
company use the HR features.

**Country pack.** A full pack adds what payroll needs:

- status (`draft` or `verified`)
- tax bands, rebate and contributions, each with a start date, end date and source
- pay frequency and contribution labels
- warning text, source links and money format

**Eswatini pack.** [`eswatini.ts`](../apps/web/domain/countries/eswatini.ts) is
marked **draft**. The engine tests give the same results as before.

| Value | Source | Still to confirm |
| --- | --- | --- |
| PAYE bands 20%, 25%, 30%, 33% and E8,200 rebate, from 2013-07-01 | ERS PAYE guide, labelled 2013/14 | The start year. People over 60 may get a higher rebate, which is not supported |
| ENPF 5% employee and 5% employer | ENPF notice: E460 at a ceiling of E4,600, shown as 230:230 | Which pay it applies to |
| ENPF monthly ceiling: 2025 E4,000, 2026 E4,300, 2027 E4,600, 2028 E4,900, 2029 E5,200 | ENPF notice, Legal Notice No. 5 of 2025 | Values from January 2030 |

**Rates live in code, not in a table.** Each change is then reviewed, tested and
recorded in Git. Every pay run also saves a full copy of the rates it used, so
later changes cannot affect it. The cost is that a new rate needs a deployment.

**The engine stays as it is.** Its field names end in `Cents`, but it only does
whole-number arithmetic, so it works for any currency. Only reading and showing
money needs the number of decimals, and that moves to `domain/money`.

**Country-specific values to remove from shared code:** `Africa/Johannesburg` in
attendance, the `E ` money prefix, `/ 100` and `* 100` conversions, ERS and ENPF
text, the Mauritius special case in the holidays route, and "for Eswatini
businesses" in the page description.

## 7. API routes

All paths start with `/api/v1`. No route accepts a company ID as proof of access.

**Roles:** O = owner, P = payroll, H = HR, E = active employee with a verified
email, seeing only their own records unless noted.

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /me` | Any linked user | Company, role, employee and set-up status |
| `POST /companies` | Signed in, not yet linked | Sign-up: creates the company and its owner |
| `POST /company/setup` | O | Appearance and country |
| `GET /company` | O P H E | Company profile |
| `PATCH /company` | O | Name, email, phone, address |
| `POST /activation` | Signed in, verified email | Links a user to their employee record |
| `POST /invitation` | Signed in, verified email | Joins a team as HR or payroll |
| `GET /team`, `POST /team/invitations`, `POST /team/invitations/{id}/cancel` | O | See the team, invite and cancel |
| `PATCH /team/members/{uid}`, `POST /team/members/{uid}/remove` | O | Change a role, or end access |
| `GET /settings/appearance`, `GET /settings/leave-types`, `GET /settings/calendar` | O P H E | Read shared settings |
| `PUT /settings/appearance`, `PUT /settings/leave-types` | O H | Change them |
| `PUT /settings/calendar` | O P H | Change calendar settings |
| `GET`, `PUT /settings/attendance` | O H | Attendance schedule |
| `GET`, `PUT /settings/notifications` | O H | In-app notifications |
| `GET`, `PUT /settings/payroll` | O P H | Payroll assumptions, see [Q1](#1-questions-that-need-your-answer) |
| `GET /employees`, `POST /employees` | O P H | List and add |
| `GET /employees/{id}` | O P H E | One employee |
| `PATCH /employees/{id}` | O P H | Email, status and leaving date |
| `GET`, `POST /employees/{id}/terms` | O P H | Job and salary history |
| `POST /employees/{id}/activation-email` | O P H | Email the portal link |
| `POST /employees/{id}/pay-items` | O P H | Add a pay item |
| `DELETE /employees/{id}/pay-items/{itemId}` | O P H | End a pay item |
| `GET /payroll/preview/{period}` | O P | Calculate without saving, and say whether the month was run |
| `POST /pay-runs` | O P | Finalise a month |
| `GET /pay-runs/{period}/payslips` | O P | Payslips in a run |
| `GET /pay-runs/{period}/payslips/{employeeId}` | O P | One payslip |
| `GET /me/payslips` | E | Own payslips |
| `GET /leave-requests` | O H | All requests |
| `POST /leave-requests/{id}/review` | O H | Approve or decline |
| `GET`, `POST /me/leave-requests` | E | Own requests |
| `GET /leave-notifications` | O H | Requests with read status |
| `PUT /leave-notifications/{id}/read` | O H | Mark as read |
| `PUT /leave-notifications/read` | O H | Mark several as read |
| `GET /calendar-events` | O P H E | Company events |
| `POST /calendar-events` | O P H | Add an event |
| `GET /attendance/tags`, `POST /attendance/tags` | O H | Door tags |
| `POST /attendance/tags/{id}/revoke` | O H | Revoke a tag |
| `GET /attendance/records` | O H | Latest 100 records |
| `POST /attendance/records/{id}/review` | O H | Approve or reject |
| `GET /attendance/summary/{day}` | O H | Daily status, calculated on the server |
| `POST /me/attendance` | E | Clock in or out, by tag or button |
| `GET /me/timesheets`, `PUT /me/timesheets/{day}` | E | Own hours |
| `POST /files` | By purpose, see section 8 | Get a short-lived upload link |
| `POST /files/{id}/complete` | The uploader | Server checks the real size and type |
| `GET /files/{id}/link` | O H, or the requester | Get a short-lived link to a leave document |
| `GET /holidays?country=&year=` | Public, as today | Public holidays |

The old `/api/attendance` and `/api/holidays` routes stay until phase 8, because
the current mobile app calls them.

### Special cases

**Sign-up.** The server creates the company ID and takes the owner from the
token. Repeating the call returns the same company.

**Activation.** The link holds a company ID and an employee ID, and both could be
altered. The server ignores the company ID. A dedicated database policy only
finds an active employee whose email matches the *verified* email in the token.
The company comes from that row.

**Joining a team.** This works the same way: a policy only finds an open invitation
for the *verified* email. The company and role come from that row, so a copied
link is useless to anyone else.

**NFC links.** A tap opens `/attend?tenant=...&tag=...`. The server uses the
company from the user's membership. If the link names a different company, or the
tag is not in the user's company, it refuses.

## 8. Permission map

Every rule in `firestore.rules` and `storage.rules` is listed. "Same" means
nobody gains or loses access.

| Rule today | Who | In the API | Change |
| --- | --- | --- | --- |
| `users` read | Own record | `GET /me` | Same |
| `users` create, company user | Any signed-in user, for any company ID | `POST /companies` only | Tighter (C1) |
| `users` create, employee | Verified email matching an active employee | `POST /activation` | Same |
| `tenants` create | Any signed-in user | One company per sign-in | Tighter (C2) |
| `tenants` read | O P H E | `GET /company` | Same |
| `tenants` update | O, with length limits | `PATCH /company` | Same |
| `members` read | O P H | Own role through `GET /me`. The owner can list the team | Tighter (C3), new (C11) |
| `members` create | Owner, at sign-up | Part of `POST /companies` | Same |
| `leaveNotificationReads` read and write | O H, own only | `/leave-notifications` | Same |
| `employees` get | O P H, or own if active | `GET /employees/{id}` | Same |
| `employees` list, create, update | O P H | `/employees` | Same |
| `settings/payroll` read and write | O P H | `/settings/payroll` | Depends on Q1 (C4) |
| `settings/calendar` read; write | O P H E; O P H | `/settings/calendar` | Same |
| `settings/appearance` read; write | O P H E; O H | `/settings/appearance` | Same |
| `settings/leaveTypes` read; write | O P H E; O H | `/settings/leave-types` | Same |
| `settings/attendance` read and write | O H | `/settings/attendance` | Same |
| `settings/notifications` read and write | O H | `/settings/notifications` | Same |
| `leaveRequests` read | O H, or own | Two routes | Same |
| `leaveRequests` create | E, for self, enabled types only | `POST /me/leave-requests` | Same |
| `leaveRequests` update | O H, pending only | `/review` | Same |
| `calendarEvents` read; create | O P H E; O P H | `/calendar-events` | Same |
| `attendanceTags` read, create, revoke | O H | `/attendance/tags` | Same |
| `attendance` read | O H, or own | `/attendance/records` for O H | Tighter (C5) |
| `attendance` create | Server only | `POST /me/attendance` | Same |
| `attendance` review | O H, pending only | `/review` | Same |
| `timesheets` read | O H, or own | Summary, and `/me/timesheets` | Same |
| `timesheets` create, update | E, for self | `PUT /me/timesheets/{day}` | Same |
| `payRuns` read | O P | `GET /pay-runs/{period}` | Same |
| `payRuns` create | O P, with any figures | `POST /pay-runs`, server's figures | Tighter (C6) |
| `payslips` read | O P, or own | Two routes | Same |
| `payslips` create | O P, any time after the run | Only with the run | Tighter (C7) |
| `payslips` update | O P, to fill in missing IDs | Not possible | Removed (C8) |
| All deletes | Nobody | Nobody | Same |
| Photo read; write | O P H, or own; O P H | `/files` | Same |
| Logo read; write | O P H; O | `/files` | Wider (C9) |
| Leave attachment create | E, for self | `/files` | Same |
| Leave attachment read | The requester, or O H | `/files` | Same |
| Leave attachment delete | The uploader, if unlinked or pending | Unlinked uploads expire | Tighter (C10) |

### Permission changes and why

| # | Change | Why |
| --- | --- | --- |
| C1 | A user can no longer link themselves to any company ID | It gave no access without a membership, but it should not be possible |
| C2 | One sign-in cannot create a second company | The app never supported it, and it left unreachable companies behind |
| C3 | Staff can no longer list all members | No screen uses it |
| C4 | No change: companies may still edit rates | Your answer to Q1 |
| C5 | Employees have no route to read their own clock records | No web or mobile screen reads them today. Easy to add with a screen |
| C6 | The browser cannot send payroll figures | Rule 9 and SAN-66 |
| C7 | Nobody can add a payslip to a finished run | The current rules allow it, which weakens "finalised" |
| C8 | Payslips can never be edited | The old rule only repaired early records. New ones always have those fields |
| C9 | Employees may read their own company's logo | The portal and payslips already show it through a public-style link |
| C10 | Attachments cannot be deleted directly | Only the clean-up after a failed submission used this |
| C11 | New: the owner can list, invite, change and remove HR and payroll users | Before, these roles existed but nobody could be given one. You asked for this on 2026-12-24 |
| C12 | HR can see the team, and invite or add people with the HR role only | You asked for this on 2026-12-26. Payroll access, role changes and removal stay with the owner |
| C13 | HR and payroll users who are employees keep their own portal | "Own" records now depend on having an employee record, not on the role. Users without one still have no portal |
| C14 | Nobody can review their own leave | Needed once reviewers can also be employees |
| C15 | Only the owner can mark a team member as having left, or undo it | It ends their team access, so HR or payroll could otherwise remove each other |
| C16 | HR and payroll cannot change their own salary, allowances or deductions | Your answer on 2026-12-26. Needed once they can also be employees |
| C17 | Nobody can review their own clock records | Your answer on 2026-12-26, for the same reason as C14 |

## 9. Behaviour that will change

Screens keep their look and wording except for the following.

| Change | Reason |
| --- | --- |
| Screens refresh on focus and by polling, not instantly | Your phase 4 instruction |
| Payroll only works for countries with a pack. Others see a clear message | Today every country silently gets Eswatini tax |
| Attendance days use the company's time zone. Eswatini is unaffected | Rule 7 |
| Money shows the company's currency. Eswatini still shows `E 1,234.00` | Rules 6 and 7 |
| Finalising asks for a review if data changed after the preview | The saved figures must match what was approved |
| Finalising needs a tick to confirm that deductions, allowances and working days were checked | Your answer to Q2 |
| Payroll is refused if an employee's deductions are higher than their pay, or if a month has no official rate | Neither can be paid correctly |
| The ENPF ceiling changes by itself each January. A value the company changed itself is kept | Your answers to Q1 and Q3 |
| HR can no longer see the payroll preview. HR never could finalise, and the page showed an error | It follows `canRunPayroll` in the old rules |
| The PDF shows the first 8 characters of the employee's ID | New IDs are too long for the box |
| The limit of 400 employees per run goes away | It was a Firestore limit |
| Duplicate work emails are refused by the database | Today only the browser checks, so two people could both succeed |
| Copying an activation link no longer mentions "older payslips prepared" | That repair is no longer needed |
| Very long names and job titles are refused (over 200 characters) | Some fields have no limit today |
| The country chosen at set-up fixes the company's currency. Changing the country in Settings later only changes the public holidays | Saved salaries are in that currency |
| An employee is saved before their photo. If the photo fails, the page says so and saving again retries only the photo | A photo must belong to an employee in the database |
| The server checks how a file really starts, so a renamed file is refused | Before, only the name was checked |
| The notifications page lists the latest 200 requests, not every one | It reloads every minute, so it must stay small |
| If two people review the same item, the second is told it was already reviewed | Before, the database refused with a technical message |
| Door tag links made by the old app do not work | Companies and tags have new IDs. Write the new link to each tag |
| The owner has a new Team page, and invited people have a Join page | You asked for this before phase 6 |
| A training company shows a yellow banner on every page | So nobody enters real people |
| People who start after a month are left out of its payroll | They were paid a full month before starting |
| A month that has not started yet cannot be finalised | One wrong choice would lock it for good |
| A finished month shows its saved figures | It showed new figures that did not match the payslips |
| The menu hides pages a role may not open | Payroll and HR users saw error messages |
| An employee can have one portal login | A second one could read the same payslips |
| The attendance summary still works when the holiday website is down | It hid the clock times too. Nobody is marked absent or late until holidays are known |
| "Deactivate" is now "Employee is leaving", and asks for the last working day | Leavers must still get their last payslip |
| Team invitations and activation links can be emailed | You asked for this before phase 6 |
| Signing up again after a dropped connection finishes the job | Before, it failed with "email already in use" and left an account with no company |

**Polling plan:** leave requests and notifications every 60 seconds. Everything
else refreshes on focus and after a save. Polling stops while the tab is hidden.

## 10. Phases

| Phase | Delivers | Linear |
| --- | --- | --- |
| 0 | This plan and the decision record | Mapping item in SAN-143 |
| 1 | Docker PostgreSQL, all tables and policies, seed data, token check, error format, separation tests, settings check at start-up, "not live" label, automatic checks on GitHub | SAN-140, SAN-143, SAN-144, SAN-52, SAN-55 |
| 2 | Companies, sign-up, activation, roles, settings, employees | SAN-147 |
| 3 | Eswatini pack, server payroll, payslips | SAN-133, SAN-65, SAN-66 |
| 4 | Leave, calendar, attendance, timesheets, notifications | SAN-148 |
| 5 | Files on R2 | SAN-62 |
| 6 | Dockerfile and written steps for the live app (first planned as a demo, see Q5) | SAN-146 |
| 7 | Mobile app uses the API | SAN-149 |
| 8 | Remove Firestore code and update the guides | SAN-150 |

Some Linear items cannot be ticked in their phase. The Neon part of SAN-140 waits
for phase 6, and "every API route has a denied case" in SAN-55 grows with each
phase.

**Screens that will be broken along the way.** After phase 2, companies exist
only in PostgreSQL, so screens that still use Firestore cannot find them. Payroll
returns in phase 3, and leave, calendar and attendance in phase 4. File uploads
return in phase 5; they already fail in the live project. **Do not merge this
branch into `main` before phase 7 is finished.**

**Keeping local work away from live.** Local runs use the made-up project ID
`demo-arcurate`. Firebase emulators treat IDs starting with `demo-` as fake, with
no live project behind them. Until phase 8, any remaining Firestore code is
pointed at an empty local Firestore emulator.

### Tests

- **Schema test:** checks that every table has a company ID, forced row-level
  security and the right owner. A new table that forgets this fails.
- **Separation tests:** run as `arcurate_app` against real PostgreSQL, with two
  companies. They cover reads, inserts, updates and forged foreign keys.
- **Route tests:** owner, payroll, HR, employee, inactive employee and a user
  from another company, with at least one refusal per route.
- **Payroll tests:** the existing engine tests, plus double finalising and
  attempts to change a finished run.

### Starting point

Checked on 2026-12-23, on `main` with the lockfile change you had staged:

| Check | Result |
| --- | --- |
| Tests | 61 passed, 8 skipped (they need the Firebase emulators) |
| Type check | Passed |
| Lint | Passed |
| Build | **Failed** in this copy, with `auth/invalid-api-key`, because there is no `.env.local`. Phase 1 adds `.env.example` and safe local values |

Flutter tests were not run.

## 11. Risks

| Risk | Effect | What we do |
| --- | --- | --- |
| The app connects with a powerful database user | Row-level security is silently ignored | Start-up check and test on the user's rights |
| The Auth emulator setting reaches the demo or live | The server would accept forged tokens | Refuse to start if it is set outside local or test |
| Eswatini rates are wrong or out of date | Wrong pay and tax | Draft pack, estimate labels, and Q2 and Q3 |
| A mistake in a finalised run cannot be fixed | A wrong payslip stays | Same as today. Reversals and corrections need their own design before real use |
| Neon free limits: 100 compute hours, 1 GB storage and 5 GB transfer a month | The live app could stop | Neon sleeps after 5 idle minutes. An open tab that polls keeps it awake, so polling stops in hidden tabs |
| Cloud Run costs money | A small bill | Run it in the Netherlands, which is in the cheaper price tier. Limit instances, sleep at zero, set the alert |
| Too many database connections | Errors under load | Small pool per container and Neon's pooled address |
| Someone scripts sign-ups or clock-ins | Fake data, used-up quota | No rate limit exists today either. Must be added before real clients |
| Salaries and ID numbers in logs | Privacy breach | Log request IDs and error codes, never bodies |
| Personal data held outside Eswatini | Possible legal limits | The training company uses made-up data only. Get legal advice before adding a client's real employees |
| The branch drifts from `main` | Painful merge | Merge `main` in at the start of each phase |

## 12. Choices made without asking

| Choice | Reason |
| --- | --- |
| The landing page is at `arcurate.app` and the app at `portal.arcurate.app` | You chose this on 2026-12-24. The landing page is a separate project, `arcurate-landing`. One address for the whole app means one login |
| PostgreSQL 17 | A mature version to use in Docker. Neon offers it. Confirm Cloud SQL before moving there |
| The app runs in the Netherlands and the database in Frankfurt | Cloud Run is cheaper there and lets us connect our own address. See [phase 6](phases/phase-6.md) |
| The standard `pg` driver | Works the same on Docker, Neon and Cloud SQL |
| All tables created in phase 1 | One reviewed design, and the separation tests cover everything from the start |
| Firebase tools fixed at version 15 | Version 16 needs Java 25. Version 15 works with Java 21 |
| The database user's name is always `arcurate_app` | Permissions are granted to it by name, and the app checks for it at start-up |
| TanStack Query in the browser | It already handles refresh on focus and polling |
| Bearer tokens, not cookies | Works for web and mobile, and avoids cookie-based forgery attacks |
| The country and currency list was written from the ISO 4217 standard, from memory | It holds currency codes, symbols and decimals, but no tax rates. Check it before a company outside Eswatini uses it. Zimbabwe uses `ZWG` |
| Removing a pay item marks it as ended | The app's database user cannot delete anything, and payroll history needs it |
| Local work shows emails in the terminal and refuses a Resend key | Testing can never email a real person |
| 50 emails a day for each company, and 3 to one person | A free sign-up cannot be used to send unwanted email |
| Pay is not worked out by days for people who start or leave during a month | The rule for this must come from a payroll practitioner. The payroll page names them, so a deduction can be added |
| The attendance summary fetches public holidays after the database work ends | A slow holiday website cannot hold up the database. If it fails, the page says so and does not guess |
| SeaweedFS stands in for R2 locally | Free, maintained, and speaks the same language as R2. MinIO no longer publishes an image |
| `aws4fetch` signs the links | Tiny and named in Cloudflare's guides. Amazon's own library is far larger |
| Photo and logo links come with the employee or company | Showing a list needs no extra request for each photo |
| Daily upload limits: 20 leave documents, 500 photos and 50 logos for each person | Nobody can fill the storage and run up a bill |
| An owner cannot be changed or removed, and there is only one | Handing a company over needs its own careful steps. Ask for it when a client needs it |
| A removed person's row is kept | It records who had access, and their past work still points to them |
| No button turns a company into a training company | A client could use it to finalise pay with unverified rates |
| No push notifications | Neither app has Firebase Cloud Messaging code today |
| Payroll uses the terms in force on the last day of the month. If there are none, it uses the earliest | Matches today's results, because current screens cannot change salary |

## 13. Bugs found, not fixed here

Rule 10 says to fix these separately.

1. **Saving the company profile probably fails for new companies.** The page
   always sends `logoUrl`, but the rules in the repo do not allow that field. The
   new API avoids this, because the logo has its own route.
2. **HR and payroll users could not be added.** Fixed on 2026-12-24 with the
   [Team page](phases/phase-5b-team-and-training.md).
3. **Payroll users saw an error on calendar pages.** Fixed in the
   [review before phase 6](phases/phase-5c-review.md).
4. **Payroll included people who had not started yet.** Fixed in the same review.
5. **There was no "Forgot password" link.** Fixed, with 6 and 7, in
   [people and email](phases/phase-5d-people-and-email.md),
   [the new look](phases/phase-5e-ui.md).
6. **People who left got no last payslip** if they were deactivated before payroll
   was finalised. Fixed with a leaving date.
7. **A salary or job title could not be changed.** Fixed.

## 14. Glossary

| Term | Meaning |
| --- | --- |
| API | The set of web addresses the apps call to read or change data |
| Migration | A saved file that changes the database structure, run in order |
| ORM | A library, here Drizzle, for writing database queries in TypeScript |
| Row-level security | PostgreSQL's own filter on which rows a user can touch |
| Transaction | A group of changes that all succeed or all fail |
| Connection pool | A small set of open database connections shared by requests |
| Foreign key | A column that must match a real row in another table |
| Minor unit | The smallest unit of a currency, such as a cent |
| Snapshot | A copy saved at a point in time, which later changes do not affect |
| Idempotent | Safe to repeat: doing it twice has the same effect as once |
| Emulator | A fake Firebase that runs on your own computer |
