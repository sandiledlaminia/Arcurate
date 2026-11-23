Arcurate is an HR and payroll app for company administrators and employees. Employees use the self-service portal to submit leave requests and access finalized payslips.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Firebase

The app uses the live Firebase project configured in `.env.local` for
Authentication and Firestore during local development as well as deployment.
Storage code targets Firebase Storage, but the project currently has no Storage
bucket and the Console requires Blaze to set it up. The apps have no emulator
mode or local seed-data workflow. Use a designated test account and avoid
creating test records in production data.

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

Firestore indexes are maintained in `firestore.indexes.json` and are not
deployed by running either app. To deploy index changes to the shared Firebase
project, run from `apps/web`:

```powershell
firebase deploy --only firestore:indexes --project ebox-d9faa
```

Index creation is asynchronous; queries that require a new index work after
Firebase reports it as `READY`. The mobile app uses these same indexes.

## Shared UI

Admin and employee portal loading states use
`components/SegmentedLoadingIndicator.tsx`, a reusable ten-square indicator
matching the mobile app. Route-level fallbacks are defined in
`app/dashboard/loading.tsx` and `app/portal/loading.tsx`.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load Inter across the app, with Plus Jakarta Sans Bold for the Arcurate wordmark. Company admins add an employee's work email and share their activation link from the employee profile.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
