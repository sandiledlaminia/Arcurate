# Arcurate: start here

Arcurate is an HR and payroll prototype for Eswatini businesses. It has a
company dashboard and employee portal on the web, plus a Flutter employee
self-service app. Both apps use the same Firebase project.

> **Moving to PostgreSQL:** this branch is replacing Firestore with PostgreSQL
> behind our own API. See the [migration plan](docs/MIGRATION-PLAN.md).
>
> **Before experimenting:** the web app now runs locally with made-up data; see
> [local setup](docs/LOCAL-SETUP.md). **The mobile app still connects to live
> Firebase**, so creating accounts or submitting leave there changes real data.
> Payroll results are estimates, not verified statutory payroll. Do not use them
> to pay employees or file tax without qualified review.

## A reading path

Read at your own pace; the sessions are suggestions rather than deadlines.
The guides describe the code in this repository, which may differ from what
is currently deployed.

1. **The big picture.** Read this page, then the
   [product overview](apps/web/PROJECT-GUIDE-2.md#1-what-the-application-is-now)
   and [routes and file map](apps/web/PROJECT-GUIDE-2.md#7-updated-folder-map-and-routes).
   Identify which work belongs to the company dashboard and which belongs to
   the employee portal.
2. **How payroll works.** Read
   [pay items and the calculation](apps/web/PROJECT-GUIDE-2.md#3-pay-items),
   the [payroll estimate and source notes](apps/web/README.md#payroll-estimates),
   and [preview and finalization](apps/web/PROJECT-GUIDE-2.md#174-preview-and-finalize-payroll).
   Work through the E10,000 example in the guide without creating a payroll run.
3. **Data and access.** Read the
   [Firestore data model](apps/web/PROJECT-GUIDE-2.md#8-current-firestore-and-storage-data-model),
   [employee activation](apps/web/PROJECT-GUIDE-2.md#161-account-activation),
   and [security model](apps/web/PROJECT-GUIDE-2.md#18-security-model-explained).
   Follow how an employee is linked to a company and why rules matter.
4. **The mobile app.** Read the
   [mobile guide](apps/mobile/docs/mobile-app.md), especially its runtime
   flow, source reference, and Firestore queries. Compare the employee
   workflows with the web portal.
5. **Working on the project.** Read the
   [web setup](apps/web/README.md), [mobile setup](apps/mobile/README.md),
   [tests and limitations](apps/web/PROJECT-GUIDE-2.md#11-verification-and-testing),
   and [learning exercises and glossary](apps/web/PROJECT-GUIDE-2.md#19-learning-exercises-and-glossary).
   Start with read-only code tracing and automated tests.

The [earlier foundation guide](apps/web/PROJECT-GUIDE.md) is useful for
learning concepts, but it documents an older version. Prefer the current
guides and the code for setup, behavior, permissions, and limitations.

## How the pieces fit together

```text
Company users ──> Next.js company dashboard ──┐
Employees ──────> Next.js employee portal ────┼──> Firebase Auth + Firestore
Employees ──────> Flutter mobile app ─────────┘            │
                                                        Storage*
```

The web dashboard creates employee profiles and payroll snapshots. Employees
activate their accounts through a web link and then view their own leave and
payslips on the web or mobile app. Firebase Authentication identifies users;
Firestore and Storage rules govern access. The mobile app reads payroll
snapshots; it does not calculate payroll.

*Storage is currently documented as unprovisioned for the shared project;
verify its status before testing photos or attachments. See the
[mobile setup](apps/mobile/README.md).

## Repository map

| Location | Purpose |
| --- | --- |
| [apps/web](apps/web/README.md) | Next.js company dashboard, employee portal, payroll engine, Firebase rules and indexes |
| [apps/mobile](apps/mobile/README.md) | Flutter employee self-service app |
| [Web project guide](apps/web/PROJECT-GUIDE-2.md) | Detailed workflows, data model, code map, limitations and glossary |
| [Mobile project guide](apps/mobile/docs/mobile-app.md) | Mobile architecture, data contracts, setup and troubleshooting |

## Running and checking the apps

Run each command from its project directory. Install dependencies only when
needed. See each app's README for prerequisites and Firebase setup.

For the web app, follow [local setup](docs/LOCAL-SETUP.md). To put it online, follow
the [hosting guide](docs/HOSTING.md).

```powershell
cd apps\mobile
flutter pub get
flutter run
flutter test
```

Tests for the pure calculation and widget code do not need real employee data.
Running the mobile app, however, connects to live Firebase. Use designated test
accounts only with the project owner's approval, and do not submit or finalize
test data in production. Never commit `.env.local` or service-account secrets.
