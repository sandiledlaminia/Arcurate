# Phase 1: the foundation

This phase adds a database, a safe way to reach it, and the first API route. No
screen uses them yet.

## Files added

Paths are inside `apps/web` unless they start with `.github` or `docs`.

### Running locally

| File | What it does | Why it is needed |
| --- | --- | --- |
| `docker-compose.yml` | Starts PostgreSQL 17, reachable only from this computer | A real database with no cloud account |
| `docker/postgres/01-create-owner.sql` | Creates the owner user, plus one database for work and one for tests | Tests can wipe their database without touching yours |
| `.env.example` | Lists every setting, with safe local values | Copy it to `.env.local` to get started |
| `drizzle.config.ts` | Tells Drizzle where the tables and migrations are | Needed by `npm run db:generate` |

### Database

| File | What it does | Why it is needed |
| --- | --- | --- |
| `server/db/schema.ts` | Describes all 21 tables | One place to see and change the design |
| `server/db/migrations/0000_tables.sql` | Creates the tables. Generated from the file above | Every database is built the same way |
| `server/db/migrations/0001_security.sql` | Row-level security, permissions, and locks on finished payroll | PostgreSQL itself keeps companies apart |
| `server/db/migrations/meta/` | Drizzle's own notes on past migrations | It uses them to work out the next change. Do not edit |
| `server/db/client.ts` | Opens a small pool of shared connections | Opening one per request would be slow |
| `server/db/transaction.ts` | Runs work as one user in one company | The only safe way to reach the tables |
| `server/db/check-user.ts` | Checks that the app's database user has limited rights | A powerful user would silently skip row-level security |
| `server/db/migrate.ts`, `scripts/migrate.ts` | Create the app's user and apply migrations | Used by `db:migrate` and the tests |
| `server/db/seed-data.ts`, `scripts/seed.ts` | Two fictional companies and their users | Something to work with, and to test separation |

### API

| File | What it does | Why it is needed |
| --- | --- | --- |
| `server/config.ts` | Reads the settings and refuses unsafe ones | A missing setting must never mean "use live" |
| `server/startup.ts`, `instrumentation.ts` | Run those checks before the server accepts requests | The app stops with a clear message instead of failing later |
| `server/auth/verify-token.ts` | Checks a Firebase sign-in token | Proves who is calling |
| `server/auth/load-actor.ts` | Finds that person's company and role in PostgreSQL | The client's word is never trusted |
| `server/api/route.ts` | Runs the same steps for every route | A route cannot forget a check |
| `server/api/errors.ts` | Turns any error into one format | Apps handle errors in one way, and private data stays out of logs |
| `app/api/v1/me/route.ts` | Returns the signed-in user, company and role | The first real route, and proof that it all works |

### Business rules

| File | What it does | Why it is needed |
| --- | --- | --- |
| `domain/permissions/permissions.ts` | Lists who may do what | Replaces the role checks in `firestore.rules` |
| `domain/errors.ts` | An error with a message that is safe to show | Separates "you may not do that" from a bug |

### Tests and checks

| File | What it does |
| --- | --- |
| `vitest.config.mts` | Splits tests into unit, database and emulator groups |
| `tests/db-setup.ts` | Rebuilds the test database from the real migrations |
| `tests/schema.db.test.ts` | Checks every table for the protections it must have |
| `tests/company-separation.db.test.ts` | Tries to read and change another company's data |
| `tests/api-foundation.db.test.ts` | Tests the API steps for each role |
| `*.test.ts` beside the code | Settings, permissions and real sign-in tokens |
| `.github/workflows/web-checks.yml` | Runs every check on GitHub for each pull request |

## Files changed

| File | Change |
| --- | --- |
| `lib/firebase.ts` | Uses the emulators locally, and stops if the settings are missing or point to the wrong project |
| `components/EnvironmentLabel.tsx` (new), `app/layout.tsx` | Show "Local: made-up data only" or "Demo: made-up data only". Hidden in live |
| `eslint.config.mjs` | Fails if `domain/` imports a framework, or a screen imports server code |
| `package.json`, `package-lock.json` | New packages and commands |
| `.gitignore` | Allows `.env.example` and ignores emulator logs |

## New packages

All are free and open source.

| Package | Used for |
| --- | --- |
| `drizzle-orm`, `drizzle-kit` | Database queries and migrations |
| `pg`, `@types/pg` | The standard PostgreSQL driver and its types |
| `tsx` | Runs the TypeScript scripts |

`firebase-tools` is downloaded when needed instead of being installed. It is
fixed at version 15 because version 16 needs Java 25.

## Before any deployment

`NEXT_PUBLIC_APP_ENV` and the server settings in `.env.example` are now
required. A deployment without them will not build or start.

## Linear

| Issue | State after this phase |
| --- | --- |
| SAN-140 | Done, except the Neon demo database, which comes in phase 6 |
| SAN-143 | Done |
| SAN-144 | Done |
| SAN-52 | Done for web locally. The separate demo database comes in phase 6. The mobile app still uses live Firebase until phase 7 |
| SAN-55 | Done for what exists. Each new route adds its own tests |
