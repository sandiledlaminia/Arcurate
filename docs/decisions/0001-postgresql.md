# 0001: Move from Firestore to PostgreSQL behind our own API

- **Status:** accepted
- **Date:** 2026-12-23
- **Details:** [migration plan](../MIGRATION-PLAN.md)

## Why change

Today the web and mobile apps talk to Firestore directly, and
[`firestore.rules`](../../apps/web/firestore.rules) is the only thing guarding
the data. That causes four problems for a payroll product:

1. **Payroll is calculated in the browser.** The rules check who saves a pay
   run, not whether the figures are right.
2. **Payroll data is relational.** Employees, rates, runs and payslips refer to
   each other, need totals, and need history by date. Firestore has no joins
   and no foreign keys.
3. **There is no safe place to work.** Both apps connect to the live project,
   even during local development.
4. **Files do not work.** Firebase Storage needs a paid plan.

## Decision

- **PostgreSQL** holds all business data, accessed with **Drizzle ORM** and
  saved migrations.
- **Our own API**, under `/api/v1` inside the existing Next.js app, is the only
  way in. There is no separate backend service.
- **Two layers separate companies.** The API checks the user's company and role,
  and PostgreSQL row-level security checks the company again.
- **Finalised payroll is locked by the database**, not only by our code.
- **Firebase Auth stays** for sign-in. Firebase Cloud Messaging stays the
  choice for push notifications, which are not built yet.
- **Plain PostgreSQL only.** We use the standard `pg` driver and no
  provider-specific features, so Docker, Neon and Cloud SQL are interchangeable.

## Options considered

| Option | Why not |
| --- | --- |
| Stay on Firestore and add server functions | Fixes server-side payroll, but not relations, history or portability. Cloud Functions needs a paid Firebase plan. |
| Supabase | It is PostgreSQL, but its main benefit is letting apps reach the database directly. We want one API in front, so we would not use most of it. |
| MySQL | No built-in row-level security, which is our second line of defence. |
| A separate backend service | A second thing to deploy, secure and pay for, with no benefit at this size. Keeping business logic free of Next.js imports leaves this open for later. |

## What we gain

- The server calculates payroll, and the database refuses changes to finalised
  runs.
- A query that forgets to filter by company returns nothing, instead of
  another company's data.
- Local work never touches live data.

## What it costs us

- We now run migrations, backups and connection limits ourselves.
- Screens no longer update instantly. They refresh on focus and by polling.
- Web and mobile do not share data until the mobile app moves in phase 7.
- Free hosting sleeps when idle, so the first visit after a quiet period is slow.

## When to revisit

- A country requires data to be stored inside its borders.
- The demo outgrows the Neon free tier, or the first paying client signs up. At
  that point, move to Cloud SQL in Johannesburg.
