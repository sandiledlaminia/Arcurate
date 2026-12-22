# Phase 2: companies, sign-up, settings and employees

Sign-up, company set-up, employee activation, login, settings and the employee
screens now use the API and PostgreSQL. They no longer touch Firestore.

## How a screen gets its data now

```text
Screen  ->  hooks/useApi.ts  ->  lib/api.ts  ->  /api/v1/...  ->  PostgreSQL
            keeps a copy         adds the        checks who
            and refreshes it     sign-in token   you are
```

Before, each screen spoke to the database itself. Now it asks the server, which
decides what that person may see or change.

## Files added

Paths are inside `apps/web`.

### Business rules (`domain/`)

These files know nothing about web pages or databases, so they are easy to test
and can be reused.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `countries/countries.ts` | Lists the 16 SADC countries with currency, decimals, time zone and language | One place for country facts, instead of "E" written on every page |
| `countries/packs.ts` | Says which countries have payroll rules. Only Eswatini, as a draft | Other countries must not silently get Eswatini tax |
| `money/money.ts` | Turns whole minor units into text such as `E 1,234.00`, and back | Not every currency has two decimals |
| `companies/company.ts` | What a valid company looks like | The server refuses anything else |
| `companies/settings.ts` | The same for each setting, plus the defaults | |
| `companies/me.ts` | The shape of the "who am I" reply | The server and the screens agree on it |
| `employees/employee.ts` | What a valid employee and pay item look like | |
| `employees/terms.ts` | Picks the job title and salary that apply on a given day | Salary history is kept, not overwritten |
| `payroll/` | The existing payroll engine, moved here from `lib/payroll/`. The calculations did not change | Rule 2: business logic has its own folder |

### Server (`server/`)

| File | What it does | Why it is needed |
| --- | --- | --- |
| `auth/link-account.ts` | Creates a company with its owner, and links an employee to their profile | The only two ways to join a company, kept together so they are easy to check |
| `companies/companies.ts` | Reads, changes and sets up a company | |
| `companies/settings.ts` | Reads and saves each setting | |
| `employees/employees.ts` | Lists, adds and changes employees and pay items | |
| `api/params.ts` | Checks that an ID in the address is a real ID | A broken link gives "not found", not a fault |
| `db/errors.ts` | Recognises "this value is already taken" | Two people can save the same email at the same moment |

### Routes (`app/api/v1/`)

`companies`, `activation`, `company`, `company/setup`, `employees`,
`employees/[id]`, its `pay-items`, and six under `settings`. Each is a few lines:
it names the permission, checks the input, and calls the server code above. The
[API guide](../API.md) describes them all.

### Browser

| File | What it does | Why it is needed |
| --- | --- | --- |
| `lib/api.ts` | Sends requests with the sign-in token | One place to handle errors |
| `components/Providers.tsx` | Shares who is signed in, and clears stored data when that changes | The next person on a shared computer must not see the last person's data |
| `hooks/useApi.ts` | Loads data, refreshes it when you return to the tab, and runs the settings forms | A refresh never overwrites what you are typing |
| `hooks/useCompanyAppearance.ts` | Applies the company's color and corners | Replaces `useTenantAppearance.ts` |

### Tests

| File | What it checks |
| --- | --- |
| `tests/companies-and-employees.db.test.ts` | Every new route, for every role, with refusals and attempts to reach another company |
| `*.test.ts` in `domain/` | Money, settings, employee rules and salary dates |

## Files changed

| File | Change |
| --- | --- |
| `app/signup`, `app/login`, `app/setup`, `app/activate` | Use the API |
| `app/dashboard/layout.tsx`, `components/EmployeePortalLayout.tsx` | Ask the API who you are, then show the right place |
| `app/dashboard/page.tsx` | Employee counts come from the API |
| `app/dashboard/settings/page.tsx` and the settings cards in `components/` | Load and save through the API |
| `app/dashboard/employees/` (both pages) | The same. Amounts use the company's currency |
| `app/dashboard/payroll/page.tsx` | Only the location of the payroll engine |
| `app/layout.tsx` | Adds `Providers` around every page |
| `lib/holidays.ts` | Takes its country list from `domain/countries` |
| `server/api/route.ts` | Adds `newUserRoute`, for people with no company yet |
| `app/api/v1/me/route.ts` | Also returns the job title |
| `package.json`, `package-lock.json` | Adds `@tanstack/react-query`, which is free. It stores and refreshes loaded data |

Removed: `lib/appearance.ts`, its test, and `hooks/useTenantAppearance.ts`. The
files above replace them.

## What you will notice

- Payroll settings say "not available" for companies outside Eswatini.
- A new photo or logo is refused with a clear message until phase 5.
- Copied activation links are shorter, because they no longer hold a company ID.
  Links copied before this phase do not work, because every ID is new.
- Payroll, leave, calendar, attendance and notifications do not work on this
  branch yet. They return in phases 3 and 4.

The full list is in the
[migration plan](../MIGRATION-PLAN.md#9-behaviour-that-will-change).

## Try it yourself

Follow [local setup](../LOCAL-SETUP.md), then:

1. Sign up at `/signup`, choose a country, and add an employee.
2. Copy the activation link and open it in a private window. Create the account
   with the employee's email.
3. Open the verification link printed in the `npm run emulators` window, then
   select "I verified my email". You should reach the employee portal.
4. Log in as `payroll@sibane.example.test` and open Settings. The company
   profile should be restricted to the owner.

## Linear

| Issue | State after this phase |
| --- | --- |
| SAN-147 | Done, except photo and logo uploads, which come with file storage in phase 5 (SAN-62) |
