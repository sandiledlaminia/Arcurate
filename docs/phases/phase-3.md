# Phase 3: country pack, payroll and payslips

The server now calculates payroll, saves it and locks it. Eswatini's rules live
in one file, with a start date, end date and source for each rate.

## How a month is finalised

1. The page asks the server for a preview. Nothing is saved.
2. You check the figures and tick the box to say so.
3. The page sends the month and a **fingerprint**: a short code that changes if
   any figure changes. It never sends the figures.
4. The server calculates again. If the fingerprint differs, it saves nothing and
   asks you to check the new figures.
5. Otherwise it saves the run and every payslip together. Pressing the button
   twice still gives one run, and PostgreSQL refuses later changes.

## Which rates are used

- Each month uses the official rates for the last day of that month.
- Companies may change any rate. Only what they really changed is kept, and the
  payroll page lists it. Everything else keeps following the official rates.
- **ENPF from January 2027:** the maximum is E460 a month. The employee pays E230
  and the employer pays E230. Only E230 comes off the payslip.
- A month with no official rate can be previewed but not finalised. ENPF has
  published ceilings up to December 2029.

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `domain/countries/eswatini.ts` | Every Eswatini rate, date, source and piece of wording | The only file to edit when a rate changes |
| `domain/payroll/pack.ts` | Describes what a country must supply, and picks the rates for a day | The payroll code never names a country |
| `domain/payroll/run.ts` | Adds up a whole month, and says why it cannot be finalised | One set of rules for the preview and the save |
| `server/payroll/payroll.ts` | Reads employees and rates, calculates, saves, and reads payslips | The browser's figures are never trusted |
| `app/api/v1/payroll/preview/[period]` | Preview route | |
| `app/api/v1/pay-runs` and the routes below it | Finalise, and read payslips | |
| `app/api/v1/me/payslips` | An employee's own payslips | The employee comes from the sign-in, not the address |
| `domain/payroll/pack.test.ts` | Tests dates, E230 + E230, company rates and refusals | |
| `tests/payroll.db.test.ts` | Tests every payroll route for each role, double finalising and other companies | |

## Files changed

| File | Change |
| --- | --- |
| `app/dashboard/payroll/` (three pages), `app/portal/payslips/page.tsx` | Use the API. The payroll page has the new check box |
| `app/dashboard/settings/page.tsx`, `app/dashboard/employees/[empId]/page.tsx` | Country wording and currency come from the pack |
| `lib/payroll/downloadPayslip.ts` and its test | Uses the company's currency. Field names match the API |
| `domain/countries/packs.ts` | Lists the real pack |
| `domain/money/money.ts` | Adds `formatAmount`, without a currency symbol, for tables |
| `domain/payroll/settings.ts`, `types.ts` | No longer hold Eswatini rates. The old three-band format is refused, because no old data is carried over |
| `domain/payroll/engine.test.ts`, `settings.test.ts` | Get the rates from the pack. The expected results did not change |
| `server/companies/settings.ts`, `server/employees/employees.ts` | Share their reading code with payroll |
| `server/api/params.ts` | Checks that a month is valid |
| `app/layout.tsx` | The page description no longer names a country |

Removed: `domain/payroll/exampleRates.ts`. Its values moved to `eswatini.ts`.

## Not included

- **Working days do not change pay.** Everyone gets a full month, as before. For
  missed days, add a deduction and remove it before the next month.
- **Someone who starts mid-month** also gets a full month, as before.
- **The higher rebate for people over 60** is not supported.
- **The rates are a draft.** A payroll practitioner must check them, and then the
  pack's status is changed to `verified`. Until then live payroll is refused.

## Try it yourself

Follow [local setup](../LOCAL-SETUP.md), then log in as
`payroll@sibane.example.test`:

1. Open Payroll. December 2026 shows a contribution of 215.00. January 2027
   shows 230.00.
2. Choose a month, tick the box and finalise. Open the payslips and download one.
3. Log in as `employee@sibane.example.test` and open Payslips.

## Linear

| Issue | State after this phase |
| --- | --- |
| SAN-66 | Done |
| SAN-65 | Done, except that companies may still edit rates, as you decided |
| SAN-133 | Payroll is done. Leave rules, tax returns, payslip layout and ID formats are not in the pack yet |
