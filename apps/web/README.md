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
Storage code targets Firebase Storage, but the project was last documented as
having no Storage bucket and the Console requires Blaze to set it up. The apps
have no emulator mode or local seed-data workflow. Use a designated test
account and avoid creating test records in production data.

New company owners complete setup after signup by choosing a company color,
corner style, and SADC country. The country controls public holidays, not
payroll rules. Owners and HR can change appearance later in Settings, including
restoring the original color and square corners; the company appearance applies
to buttons, cards, and other controls across both web portals, while icon
artwork stays unchanged and each user still chooses their own light or dark mode.
Existing companies retain the original appearance until changed. Deploy the
updated Firestore rules before releasing these web changes.

Owners and HR users see their unread leave-request notification count in the
dashboard header and beside Leave & Day Offs. The bell shows the five most
recent requests and links to the full history, including previously reviewed
requests. Clicking an entry marks it read for that admin and opens leave review;
other admins have their own read status. HR can enable or disable these
notifications in Settings. Email delivery is not implemented. Deploy the
Firestore rules before releasing this update. The current implementation
subscribes to the full leave-request history and per-admin read receipts; large
histories will require a scalable notification backend.

HR can enable or disable sick and other leave requests in Settings; existing
requests are unaffected. Annual leave balances and accrual are not enforced
by the current system.

Employees can record decimal hours per day in **Attendance**, and can update
past entries. Owners and HR can see submitted timesheets by date in the
attendance dashboard: select the same date the employee reported. Submitted
hours remain visible if the employee is now inactive or the reported date
precedes their recorded start date; such rows are labelled and do not receive
calculated attendance statuses or overtime. These hours are employee-reported
and are not proof of presence. Deploy the Firestore rules before releasing the
updated clients.
Reported hours remain visible when the schedule or country is missing, or
attendance details cannot be loaded; statuses and overtime are not calculated
until those details are available.
The ESS and mobile Attendance pages show a month calendar that marks days with
a submitted timesheet in green; tapping a day loads it for editing. The admin
Attendance page opens with a month grid (employees down, days across, green where
a timesheet was submitted), plus lists of who has and has not submitted for the
selected day (today by default) and a filter for employees with no timesheet
that month. Owners and
HR get a timesheet bell (requires the `notifications` and `timesheets`
features, and the existing in-app notifications setting) listing recent
submissions; a timesheet edited after it was opened becomes unread again.
Read receipts live in `members/{uid}/timesheetNotificationReads`.
The attendance summary uses the current company-wide schedule, including for
past dates. Late is based on the configured start time; overtime is the time
between clock-in and clock-out above the configured daily hours, without
deducting breaks. Absent means no non-rejected clock-in on a past scheduled workday that
isn't a holiday or approved leave; it is an inference, not proof of absence.
Clock claims and these calculated statuses must not be used as verified payroll
evidence. The schedule and attendance day use Africa/Johannesburg time.

## Public holidays and calendar events

Select a SADC country under **Settings → Leave and calendar** to show national
public holidays in the web calendar and employee agendas. Holiday dates are
provided by [Nager.Date](https://date.nager.at); Mauritius uses
[OpenWorkdays](https://openworkdays.com), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and available for
2024–2030. Estimated holidays are labelled. Verify dates against local
authorities, especially regional or newly announced holidays. A provider
outage or unavailable year is shown as an error rather than an empty calendar.
HR can add company events, holidays, training and birthdays manually; these
are one-time events and do not repeat automatically.

## Clock in/out (direct Firestore)

The ESS portal and the mobile app write clock in/out records straight to
`tenants/{tenant}/attendance/{employeeId}__{yyyy-MM-dd}`. `firestore.rules`
allow one check-in and one check-out per employee per Africa/Johannesburg day,
using the server time, and always mark them `unverified` / `pending` HR review.
A wrong device date/time is rejected. **Deploy the rules** (`firebase deploy
--only firestore:rules`) for this to work.

**Later work:** the server `/api/attendance` route and NFC tag flow (Firebase
Admin credentials, public HTTPS origin, `ATTENDANCE_ORIGIN` in mobile) are
deferred. Records from that route use hashed ids, so once both paths are used an
employee-day could have two records; unify them then.

## NFC attendance

Attendance is an **unverified claim**, not proof of physical presence. A static
tag URL can be copied, shared, relayed, or opened by a web page; an authenticated
employee can therefore record attendance remotely. Do not use these records
as trusted payroll evidence without independent review. There is no GPS,
device attestation, cryptographic tag verification, or abuse rate limiter in
this release. Protect the endpoint with deployment-level rate limiting and
monitoring, and use an independently designed presence-verification mechanism
before treating attendance as verified.

An owner or HR user can create and revoke door tags under **Attendance**.
Employees can also clock in and out from the web or mobile Attendance screen
without a tag. Both methods share one check-in and one check-out per day and
create unverified records for HR review.
Write the displayed HTTPS URL as an NDEF URI to each physical tag. The URL is
public, contains no credentials, and can be copied; revoking a tag disables
future submissions. Always create tags on the production site's canonical
domain. A verified, active employee signs in normally; the tap is submitted
automatically. The first accepted tap is check-in, a tap within one minute is
ignored, and the next tap is check-out. Further taps that day are ignored.
The day is the server's Africa/Johannesburg calendar day, so overnight shifts
crossing midnight need manual handling. Browser reloads and retries use the
same request ID; a fresh link navigation is another tap.

Owners and HR can see the latest 100 records and approve or reject pending
records. A later check-out resets the record to pending, replacing any earlier
review. Approval is a manager decision, not a technical verification of
presence. Establish a separate procedure for corrections, overnight shifts,
older records, retention, privacy notices and disputes before deployment.

### Deployment prerequisites

1. Choose a public HTTPS domain and deploy this Next.js app on it. Configure
   the existing web Firebase environment variables and Firebase Auth authorized
   domains. The `/attend` page is the browser fallback.
2. The Node.js server needs Firebase Admin Application Default Credentials
   for the same Firebase project as the clients. Set `GOOGLE_CLOUD_PROJECT`
   to that project and provide a least-privilege service identity via the
   hosting provider's workload identity, or set
   `GOOGLE_APPLICATION_CREDENTIALS` to a protected service-account file.
   Never expose credentials in client-side environment variables or commit
   them. The service identity needs Firebase Auth user lookup and Firestore
   read/write access. Token revocation checking requires user lookup.
3. Deploy `firestore.rules` to the same project before enabling attendance:
   `firebase deploy --only firestore:rules --project <project-id>`.
   Clients cannot create or delete attendance records or access request
   idempotency documents. Owner/HR users can manage tags and review records.
   Admin SDK credentials bypass Firestore rules and must remain server-only.
4. Configure `ANDROID_APP_LINK_SHA256` as a comma-separated list of SHA-256
   certificate fingerprints (colon-separated hexadecimal). Configure
   `IOS_APP_LINK_TEAM_ID` and `IOS_APP_LINK_BUNDLE_ID` for the actual Apple
   team and registered app. The server serves the corresponding JSON at
   `/.well-known/assetlinks.json` and
   `/.well-known/apple-app-site-association`. Missing or invalid settings
   return HTTP 503. These endpoints must be publicly reachable over HTTPS
   without redirects, authentication, or a CDN rewrite.
5. Configure and rebuild the mobile app as described in
   [the mobile README](../mobile/README.md). Verify both association endpoints,
   Android App Links / iOS Universal Links and NFC behavior on real signed
   devices; platform settings and the user's link preferences can cause the
   browser fallback to open instead. iOS Firebase registration is still
   required.

The API verifies a non-revoked Firebase ID token, verified email, tenant
membership through the employee profile, active employee status and an active
tag. It writes one per-employee/day record in a Firestore transaction with a
server-side timestamp; a separate per-request document makes retries
idempotent. Request documents contain no token but persist until an operator
establishes a retention policy. The 60-second cooldown prevents accidental
double taps; it is not a security rate limit. Direct Firestore writes to
attendance records are denied except for the restricted review fields.

To exercise attendance authorization and concurrent taps without accessing the
live project, run from `apps/web` with Firebase CLI and Java installed:

```powershell
firebase emulators:exec --project demo-attendance --only 'auth,firestore' 'npx vitest run lib/attendance-emulator.test.ts'
```

The emulator test is skipped unless both emulator host variables point to
localhost.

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

## Company access and support

Company plans and feature overrides are managed in Arcurate HQ. The web app listens for entitlement changes, hides unavailable features, and blocks suspended companies. Companies without a plan or status retain all features for compatibility. Attendance requests are also checked by the server; Firestore rules block selected suspended-company writes. These UI gates are not a substitute for full server-side feature enforcement.

Company members can use **Help & support** to create and follow tickets. Only open tickets accept customer replies. Firestore rules protect plan and HQ-managed fields and restrict ticket access to company members. Deploy rules separately after reviewing and testing them; no deployment is performed by the app.
