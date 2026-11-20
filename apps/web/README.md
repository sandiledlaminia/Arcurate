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
bucket and the Console requires Blaze to set it up. There is no emulator mode
or local seed-data workflow. Use a designated test account and avoid creating
test records in production data.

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
