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
| 403 | `email_not_verified` | An employee must verify their email first |
| 403 | `employee_inactive` | The employee has been deactivated |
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
    "logoUrl": null
  },
  "employee": {
    "id": "21000000-0000-4000-8000-000000000001",
    "fullName": "Kagiso Example",
    "jobTitle": "Site supervisor"
  }
}
```

- `role` is `owner`, `payroll`, `hr` or `employee`.
- `employee` is `null` for every other role.
- While `company.status` is `setup`, the country, currency, time zone and
  language may be `null`.
- `logoUrl` is `null` until file storage arrives in phase 5.

### Sign-up and activation

These two routes are for signed-in people with no company yet.

| Route | Send | Returns |
| --- | --- | --- |
| `POST /companies` | `{ "name" }` | `{ "companyId" }`. The caller becomes the owner |
| `POST /activation` | `{ "employeeId" }` | `{ "companyId", "employeeId" }`. Needs a verified email that matches an active employee |

Both are safe to repeat. Errors: 409 `already_linked`, 403 `activation_refused`.

### Company

| Route | Who | Send |
| --- | --- | --- |
| `GET /company` | Everyone | |
| `PATCH /company` | Owner | `{ "name", "contactEmail", "contactPhone", "address" }` |
| `POST /company/setup` | Owner, once | `{ "color", "corners", "countryCode" }` |

Set-up takes the currency, time zone and language from the country. A second
call returns 409 `already_set_up`.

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
| `PATCH /employees/{id}` | `{ "email", "status" }`, either or both | The employee |
| `POST /employees/{id}/pay-items` | `{ "name", "kind", "taxable", "reducesTaxable", "amountMinor" }` | The employee |
| `DELETE /employees/{id}/pay-items/{itemId}` | | The employee |

- Money is in whole minor units. `basicSalaryMinor: 1234567` with currency `SZL`
  means E 12,345.67.
- Errors: 409 `email_taken`, 409 `too_many_pay_items` (the limit is 30), 409
  `setup_required`.

### Payroll

For the owner and payroll. A period is a month, such as `2027-01`.

| Route | Send | Returns |
| --- | --- | --- |
| `GET /payroll/preview/{period}` | | Every figure for the month, without saving |
| `POST /pay-runs` | `{ "period", "fingerprint", "confirmed": true }` | `{ "period", "alreadyFinalized" }` |
| `GET /pay-runs/{period}/payslips` | | `{ "payslips": [...] }`, sorted by name |
| `GET /pay-runs/{period}/payslips/{employeeId}` | | One payslip |
| `GET /me/payslips` | | An employee's own payslips, newest first. Employees only |

- The server calculates every figure. `fingerprint` comes from the preview and
  proves which figures the person checked.
- In the preview, `problem` says why the month cannot be finalised, or is `null`.
  `changedRates` lists values the company set itself.
- Finalising twice is safe. The second call saves nothing and returns
  `"alreadyFinalized": true`.
- Errors: 409 `figures_changed` (load the preview again), 409 `cannot_finalize`,
  409 `payroll_unavailable`, 400 `invalid_period`.

## Adding a route

1. Create `app/api/v1/<path>/route.ts` and wrap the handler in `apiRoute`.
2. Name the permission it needs. Add it to `domain/permissions/permissions.ts`
   if it is new.
3. Describe the expected input with Zod in `body`.
4. Routes for people with no company yet use `newUserRoute` instead. Avoid it
   unless you must, because it does not check a role.
5. Use the `tx` you are given for every query. It is limited to one company.
6. Test it with at least one refused request, and document it here.
