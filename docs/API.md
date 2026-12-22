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
- `fields` only appears when specific inputs are wrong.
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
    "language": "en"
  },
  "employee": {
    "id": "21000000-0000-4000-8000-000000000001",
    "fullName": "Kagiso Example"
  }
}
```

- `role` is `owner`, `payroll`, `hr` or `employee`.
- `employee` is `null` for every other role.
- While `company.status` is `setup`, the country, currency, time zone and
  language may be `null`.

## Adding a route

1. Create `app/api/v1/<path>/route.ts` and wrap the handler in `apiRoute`.
2. Name the permission it needs. Add it to `domain/permissions/permissions.ts`
   if it is new.
3. Describe the expected input with Zod in `body`.
4. Use the `tx` you are given for every query. It is limited to one company.
5. Test it with at least one refused request, and document it here.
