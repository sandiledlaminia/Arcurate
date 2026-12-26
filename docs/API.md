# Arcurate API, version 1

The web app and, from phase 7, the mobile app use this API. Paths start with
`/api/v1`. The full list of planned routes is in the
[migration plan](MIGRATION-PLAN.md#7-api-routes). This page documents the routes
that exist.

## Signing in

Send the user's Firebase ID token with every request:

```text
Authorization: Bearer <token>
```

The server works out the company and role from the token. Do not send a company
ID; it would be ignored.

## Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "not_allowed",
    "message": "You do not have permission to do this.",
    "fields": { "name": "Enter a name." },
    "requestId": "42f75cfb-0049-4507-8702-a49f0b9e6dab"
  }
}
```

- Use `code` in programs. It does not change.
- Show `message` to people.
- `fields` only appears when specific inputs are wrong. If only one is wrong,
  `message` is about that one.
- `requestId` matches the server log, and the `X-Request-Id` response header.

Any route can return these:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `invalid_input`, `invalid_json`, `body_too_large` | Something is wrong with what was sent |
| 401 | `sign_in_required`, `session_invalid` | Sign in again |
| 403 | `not_linked` | The account has no company |
| 403 | `access_removed` | The owner removed this person from the team |
| 403 | `email_not_verified` | Anyone with an employee record must verify their email first |
| 403 | `employee_inactive` | The employee has left. This also ends any HR or payroll role |
| 403 | `not_allowed` | The role does not have permission |
| 404 | `not_found` | It does not exist, or it belongs to someone else |
| 500 | `internal_error` | A fault on our side |

## Routes

### `GET /api/v1/me`

Who is signed in. Any linked user may call it.

```json
{
  "uid": "kopano-employee",
  "email": "employee@kopano.example.test",
  "role": "employee",
  "company": {
    "id": "20000000-0000-4000-8000-000000000000",
    "name": "Kopano Works",
    "status": "active",
    "countryCode": "BW",
    "currency": "BWP",
    "timeZone": "Africa/Gaborone",
    "language": "en",
    "logoUrl": null,
    "isTraining": false
  },
  "employee": {
    "id": "21000000-0000-4000-8000-000000000001",
    "fullName": "Kagiso Example",
    "jobTitle": "Site supervisor"
  }
}
```

- `role` is `owner`, `payroll`, `hr` or `employee`.
- `employee` is set for anyone with an employee record. HR and payroll users may
  have one too, and can then use every `/me/...` route. Otherwise it is `null`.
- While `company.status` is `setup`, the country, currency, time zone and
  language may be `null`.
- `logoUrl` is a private link that lasts up to two hours, or `null`. Do not store it.
- `isTraining` is `true` for a company that only holds made-up data. Its payslips
  have a `ratesLabel` that starts with `TRAINING-`.

### Sign-up, activation and joining a team

These routes are for signed-in people with no company yet.

| Route | Send | Returns |
| --- | --- | --- |
| `POST /companies` | `{ "name" }` | `{ "companyId" }`. The caller becomes the owner |
| `POST /activation` | `{ "employeeId" }` | `{ "companyId", "employeeId" }`. Needs a verified email that matches an active employee |
| `POST /invitation` | `{ "invitationId" }` | `{ "companyId" }`. Needs a verified email that matches an open invitation |

All are safe to repeat. Errors: 409 `already_linked`, 409 `already_activated` (the
employee already has a login), 403 `activation_refused`,
403 `invitation_refused`.

### Company

| Route | Who | Send |
| --- | --- | --- |
| `GET /company` | Everyone | |
| `PATCH /company` | Owner | `{ "name", "contactEmail", "contactPhone", "address" }` |
| `POST /company/setup` | Owner, once | `{ "color", "corners", "countryCode" }` |

Set-up takes the currency, time zone and language from the country. A second
call returns 409 `already_set_up`.

### Team

A role is `hr` or `payroll`. HR may only give the `hr` role, and only cancel
invitations for it.

| Route | Who | Send | Returns |
| --- | --- | --- | --- |
| `GET /team` | Owner, HR | | `{ "members": [...], "candidates": [...], "invitations": [...] }`, only open invitations |
| `POST /team/members` | Owner, HR | `{ "employeeId", "role" }` | `{ "uid" }`. Works at once, for an employee who has activated their portal |
| `POST /team/invitations` | Owner, HR | `{ "email", "role" }` | The invitation. It lasts 14 days and replaces an earlier one for the same email |
| `POST /team/invitations/{id}/cancel` | Owner, HR | | `{ "id" }` |
| `PATCH /team/members/{uid}` | Owner | `{ "role" }` | `{ "uid" }` |
| `POST /team/members/{uid}/remove` | Owner | | `{ "uid" }`. Access ends with their next request. An employee keeps their own portal |

- `POST /team/invitations` emails the link and adds `emailed` to its reply. When
  that is `false`, send the person `/join?invitationId=<id>` yourself.
- `candidates` are employees who could be given a role: `{ "employeeId", "fullName", "email" }`.
- A member's `employee` is `{ "id", "fullName", "hasLeft" }`, or `null` if they are not an employee.
- To bring back someone who was removed, invite them again, or pick them from `candidates`.
- Errors: 409 `already_member`, 409 `already_invited`, 409 `owner_protected`,
  409 `activate_first` (an employee with no portal login yet), 403 `owner_only`.

### Settings

`GET` reads a setting and `PUT` replaces it. Both return the current value. If
nothing has been saved, `GET` returns the defaults.

| Path | Who reads | Who changes | Value |
| --- | --- | --- | --- |
| `/settings/appearance` | Everyone | Owner, HR | `{ "color", "corners" }` |
| `/settings/leave-types` | Everyone | Owner, HR | `{ "sickEnabled", "otherEnabled" }` |
| `/settings/calendar` | Everyone | Owner, payroll, HR | `{ "weekStartsOn", "includeWeekendsInLeaveDayCount", "countryCode" }` |
| `/settings/attendance` | Owner, HR | Owner, HR | `{ "startTime", "workdays", "dailyHours" }`, or `null` if never saved |
| `/settings/notifications` | Owner, HR | Owner, HR | `{ "inAppLeaveRequests" }` |
| `/settings/payroll` | Owner, payroll, HR | Owner, payroll, HR | `{ "settings" }`, which is `null` when the country has no payroll rules |

Each save of the payroll settings adds a row, so earlier values stay on record.
`GET /settings/payroll` also returns `asOf`, the day the rates are for. Send it
back with `PUT`: `{ "asOf", "settings" }`, where `settings` is the flat form made
by `serializePayrollSettings`. Only values that differ from the official rates on
that day count as the company's own. `PUT` returns 409 `payroll_unavailable` when the country has no payroll rules.

### Employees

For the owner, payroll and HR. An employee may only use `GET /employees/{id}`,
and only with their own ID.

| Route | Send | Returns |
| --- | --- | --- |
| `GET /employees` | | `{ "employees": [...] }`, sorted by name |
| `POST /employees` | `{ "fullName", "email", "idNumber", "jobTitle", "startDate", "basicSalaryMinor" }` | The employee |
| `GET /employees/{id}` | | The employee |
| `PATCH /employees/{id}` | Any of `{ "email", "status", "leavingDate" }` | The employee |
| `GET /employees/{id}/terms` | | `{ "terms": [...] }`, the job and salary history, newest first |
| `POST /employees/{id}/terms` | `{ "validFrom", "jobTitle", "basicSalaryMinor" }` | The employee. 403 `own_pay` for yourself |
| `POST /employees/{id}/activation-email` | | `{ "sentTo" }` |
| `POST /employees/{id}/pay-items` | `{ "name", "kind", "taxable", "reducesTaxable", "amountMinor" }` | The employee. 403 `own_pay` for yourself |
| `DELETE /employees/{id}/pay-items/{itemId}` | | The employee. 403 `own_pay` for yourself |

- Money is in whole minor units. `basicSalaryMinor: 1234567` with currency `SZL`
  means E 12,345.67.
- `leavingDate` is the last working day. Portal access ends the next day, and
  `status` then reads `inactive`. Sending `"status": "inactive"` ends access at
  once. Sending `"status": "active"` clears the leaving date.
- A second change with the same `validFrom` corrects the first.
- Each company can send 50 emails in 24 hours, and 3 to one person.
- Errors: 409 `cannot_activate`, 409 `too_many_emails`, 503 `email_unavailable`, 409 `email_taken`, 409 `too_many_pay_items` (the limit is 30), 409
  `setup_required`.

### Payroll

For the owner and payroll. A period is a month, such as `2027-01`.

| Route | Send | Returns |
| --- | --- | --- |
| `GET /payroll/preview/{period}` | | Every figure for the month, without saving |
| `POST /pay-runs` | `{ "period", "fingerprint", "confirmed": true }` | `{ "period", "alreadyFinalized" }` |
| `GET /pay-runs` | | `{ "payRuns": [...] }`: every finalized month with its totals, newest first |
| `GET /pay-runs/{period}/payslips` | | `{ "payslips": [...] }`, sorted by name |
| `GET /pay-runs/{period}/payslips/{employeeId}` | | One payslip |
| `GET /me/payslips` | | An employee's own payslips, newest first. Employees only |

- The server calculates every figure. `fingerprint` comes from the preview and
  proves which figures the person checked.
- For a finished month, the preview returns the figures that were saved, with
  `finalized: true`.
- People who start after the month, or left before it, are left out. `partMonth`
  names people who started or left during it. Their figures are still a full month. A month that has not started yet
  can only be previewed.
- In the preview, `problem` says why the month cannot be finalised, or is `null`.
  `changedRates` lists values the company set itself.
- Finalising twice is safe. The second call saves nothing and returns
  `"alreadyFinalized": true`.
- Errors: 409 `figures_changed` (load the preview again), 409 `cannot_finalize`,
  409 `payroll_unavailable`, 400 `invalid_period`.

### Leave

Dates are days, such as `2027-03-01`. A request is `pending`, `approved` or
`declined`.

| Route | Who | Send | Returns |
| --- | --- | --- | --- |
| `GET /me/leave-requests` | Employee | | `{ "leaveRequests": [...] }`, their own, newest first |
| `POST /me/leave-requests` | Employee | `{ "leaveType", "startDate", "endDate", "reason" }`, and `"attachmentFileId"` if there is a document | The request |
| `GET /leave-requests` | Owner, HR | | `{ "leaveRequests": [...] }`, everyone's, newest first |
| `POST /leave-requests/{id}/review` | Owner, HR | `{ "status": "approved" }` or `"declined"` | `{ "id", "status" }`. 403 `own_request` for your own leave |
| `GET /leave-notifications` | Owner, HR | | `{ "enabled", "notifications": [...] }`, the latest 200, each with `read` |
| `PUT /leave-notifications/read` | Owner, HR | `{ "ids": [...] }`, 1 to 200 | `{ "ids" }`, the ones now read |
| `PUT /leave-notifications/{id}/read` | Owner, HR | | `{ "id", "read" }`. The ID is the leave request's |

- `leaveType` is `annual`, `sick` or `other`.
- `attachment` is `{ "id", "name" }` or `null`. See [Files](#files) to upload or
  download one.
- Errors: 409 `leave_type_unavailable`, 409 `already_reviewed`, 409
  `attachment_unavailable`.

### Calendar

| Route | Who | Send | Returns |
| --- | --- | --- | --- |
| `GET /calendar-events` | Everyone | | `{ "events": [...] }` |
| `POST /calendar-events` | Owner, payroll, HR | `{ "title", "category", "startDate", "endDate", "description" }` | The event |
| `GET /holidays?country=SZ&year=2027` | Anyone, without signing in | | `{ "holidays": [{ "date", "name" }] }` |

- `category` is `company`, `holiday`, `training` or `birthday`.
- 503 `holidays_unavailable` means the public holiday website did not answer.

### Attendance and timesheets

A day is a calendar day in the company's time zone. Times are in UTC.

| Route | Who | Send | Returns |
| --- | --- | --- | --- |
| `POST /me/attendance` | Employee | See below | `{ "action", "day" }` |
| `GET /me/timesheets` | Employee | | `{ "timesheets": [{ "day", "hours" }] }` |
| `PUT /me/timesheets/{day}` | Employee | `{ "hours" }`, from 0 to 24 | The timesheet |
| `GET /attendance/tags` | Owner, HR | | `{ "tags": [...] }` |
| `POST /attendance/tags` | Owner, HR | `{ "name" }` | The tag |
| `POST /attendance/tags/{id}/revoke` | Owner, HR | | The tag, with `"active": false` |
| `GET /attendance/records` | Owner, HR | | `{ "records": [...] }`, the latest 100 |
| `POST /attendance/records/{id}/review` | Owner, HR | `{ "status": "approved" }` or `"rejected"` | `{ "id", "reviewStatus" }`. 403 `own_record` for your own |
| `GET /attendance/summary/{day}` | Owner, HR | | `{ "missing", "holidaysUnknown", "rows": [...] }` |

- **A button** sends `{ "requestId", "action" }`, where `action` is `check-in` or
  `check-out`.
- **A door tag** sends `{ "requestId", "tagId", "companyId" }`. The server decides
  the action, which can also be `duplicate` (within a minute of checking in) or
  `complete` (already checked out). `companyId` is only compared with the
  employee's own company.
- Make a new `requestId` for each tap, and send the same one again if you retry.
  The server then repeats its first answer and never counts the tap twice.
- In the summary, `missing` is `schedule` or `country` when a setting must be
  filled in first. Otherwise it is `null`.
- `holidaysUnknown` is `true` when the public holiday website did not answer. Nobody
  is marked absent or late then.
- Errors: 403 `tag_not_allowed`, 409 `clock_refused`, 409 `request_id_used`,
  409 `already_reviewed`, 400 `invalid_day`.

### Files

| Route | Who | Send | Returns |
| --- | --- | --- | --- |
| `POST /files` | Depends on `purpose` | `{ "purpose", "name", "contentType", "sizeBytes" }` | `{ "id", "upload": { "url", "headers" } }` |
| `POST /files/{id}/complete` | The uploader | | `{ "id" }` |
| `GET /files/{id}/link` | Owner, HR, or who sent the request | | `{ "url" }`, which works for one minute |

| `purpose` | Who | Allowed |
| --- | --- | --- |
| `profile_photo` | Owner, payroll, HR. Also send `employeeId` | JPEG, PNG, GIF or WebP up to 5 MB |
| `company_logo` | Owner | JPEG, PNG or WebP up to 2 MB |
| `leave_attachment` | Employee | PDF, JPEG or PNG up to 5 MB |

To upload a file:

1. Call `POST /files`.
2. Send the file to `upload.url` with `PUT` and exactly `upload.headers`, within
   five minutes. Do not send the sign-in token there.
3. Call `complete`. A photo or logo is in use from this moment. For a leave
   document, send the `id` as `attachmentFileId` with the request.

- Photos appear as `photoUrl` on employees. Like `logoUrl`, it is a private link
  that expires.
- Errors: 400 `invalid_file` (the content is not an allowed type), 409
  `not_uploaded`, 409 `file_changed`, 409 `too_many_uploads`, 503
  `storage_unavailable`.

## Adding a route

1. Create `app/api/v1/<path>/route.ts` and wrap the handler in `apiRoute`.
2. Name the permission it needs. Add it to `domain/permissions/permissions.ts`
   if it is new.
3. Describe the expected input with Zod in `body`.
4. Routes for people with no company yet use `newUserRoute` instead. Avoid it
   unless you must, because it does not check a role.
5. Use the `tx` you are given for every query. It is limited to one company.
6. Test it with at least one refused request, and document it here.
