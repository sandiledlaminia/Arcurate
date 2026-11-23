# Arcurate Web

Arcurate is an HR and payroll app for company administrators and employees. Employees use the self-service portal to submit leave requests and access finalized payslips. For a guided introduction, start with the [repository reading path](../../README.md).

## Getting Started

From `apps/web`, install dependencies if needed and run the development server:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to go to company signup.
Existing users can follow the login link; the login page also links to signup.

## Firebase

The app uses the live Firebase project configured in `.env.local` for
Authentication and Firestore during local development as well as deployment.
Storage code targets Firebase Storage, but the project was last documented as having no Storage
bucket and the Console requires Blaze to set it up. There is no emulator mode
or local seed-data workflow. Use a designated test account and avoid creating
test records in production data.

## Payroll estimates

The monthly payroll preview uses the four-band table and ordinary E8,200
rebate published in the [ERS PAYE guide](https://www.ers.org.sz/IncomeTax/Paye)
(labelled 2013/14 by ERS), plus the
[ENPF 2026 notice](https://enpf.co.sz/) wage ceiling of E4,300. The ERS
calculator displays E215 ENPF but, in observed tests, does not subtract it
from taxable pay; the guide says to deduct statutory ENPF. Payroll settings
offer both treatments, defaulting to the guide. Allowable deductions must be
explicitly marked on employee pay items.

These are estimates, not complete statutory payroll: eligibility, contribution
base, non-cash benefits, individual reliefs, other rates and effective dates
need professional verification. Settings are not effective-dated; review them
for every pay period. Old three-band example settings are replaced by the
defaults when read; save the settings to persist the replacement. Finalized
payroll is unchanged. The updated `firestore.rules` must be deployed before
the new settings format or HR access will work against Firebase.

## Rules and indexes

Firestore indexes are maintained in `firestore.indexes.json` and are not
deployed by running either app. To deploy index changes to the shared Firebase
project, run from `apps/web`:

```powershell
firebase deploy --only firestore:indexes --project ebox-d9faa
```

Index creation is asynchronous; queries that require a new index work after
Firebase reports it as `READY`. The mobile app uses these same indexes.
Review the target project and obtain approval before deploying rules or indexes
to the shared Firebase project.

## Shared UI

Admin and employee portal loading states use
`components/SegmentedLoadingIndicator.tsx`, a reusable ten-square indicator
matching the mobile app. Route-level fallbacks are defined in
`app/dashboard/loading.tsx` and `app/portal/loading.tsx`.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load Inter across the app, with Plus Jakarta Sans Bold for the Arcurate wordmark. Company admins add an employee's work email and share their activation link from the employee profile.

## Checks and further reading

Run `npm test` for unit tests, `npx tsc --noEmit` for type-checking, and
`npm run lint` for linting. See the [web project guide](PROJECT-GUIDE-2.md)
for routes, workflows, the data model, and limitations.
