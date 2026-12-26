# Running Arcurate on your own computer

Everything here runs locally with made-up data. Nothing can reach the live
Firebase project.

## What you need

- Node.js 22
- Docker, and permission to use it (`docker ps` should not show an error)
- Java 21 or newer, for the Firebase emulators

## First time

Run these from `apps/web`:

```bash
npm install
cp .env.example .env.local   # settings; the example values work as they are
npm run db:up                # start PostgreSQL and file storage
npm run db:migrate           # create the tables
```

Then use two terminals:

```bash
npm run emulators            # terminal 1: leave this running
```

```bash
npm run db:seed              # terminal 2: add the made-up companies
npm run dev                  # then open http://localhost:3000
```

The emulator forgets its users when it stops, so run `npm run db:seed` again
each time you restart it. Running it twice is harmless.

## Seed accounts

Every password is `local-only-123`.

| Company | Country | Accounts |
| --- | --- | --- |
| Sibane Traders | Eswatini | `owner@`, `payroll@`, `hr@`, `employee@` and `inactive@sibane.example.test` |
| Kopano Works | Botswana | `owner@`, `payroll@`, `hr@`, `employee@` and `inactive@kopano.example.test` |

The `inactive@` accounts belong to people who have left, so the portal refuses
them. You can also sign up with any made-up email. The emulator does not send
real email: the verification link is printed in the `npm run emulators` window.

> **After phase 5**, every screen works, including photos, logos and leave
> documents.

## Commands

| Command | What it does |
| --- | --- |
| `npm run db:up` / `npm run db:down` | Start or stop PostgreSQL and file storage. Your data is kept |
| `npm run db:generate` | Write a migration after you change `server/db/schema.ts` |
| `npm run db:migrate` | Apply new migrations |
| `npm run db:seed` | Add the made-up companies and users |
| `npm run company:training -- <company ID>` | Turn a new company into a training company. It cannot be undone |
| `npm run storage:check` | Test file storage with a tiny made-up file. See [R2 setup](R2-SETUP.md) |
| `npm run emulators` | Start the Firebase emulators |
| `npm test` | Unit tests. Needs nothing running |
| `npm run test:db` | Database and API tests. Needs `db:up`. Uses its own database, so your local data is safe |
| `npm run test:emulators` | Sign-in and old attendance tests. Stop `npm run emulators` first, because both use the same ports |

To look inside the database:

```bash
docker compose exec postgres psql -U postgres arcurate
```

The `postgres` user is an administrator, so it sees every company. The app never
uses it.

## If something goes wrong

| Message | What to do |
| --- | --- |
| `permission denied while trying to connect to the docker API` | Run `sudo usermod -aG docker $USER`, then log out and back in |
| `Arcurate did not start` | Read the lines below it. They name the setting to fix |
| `Firebase project "..." does not match APP_ENV "local"` | `.env.local` has settings from a real project. Copy the values from `.env.example` again |
| `ECONNREFUSED 127.0.0.1:5432` | Run `npm run db:up` |
| `Missing or invalid settings: STORAGE_...` | Copy the `STORAGE_` lines from `.env.example` into `.env.local` |
| `File storage is not answering` or `The upload did not finish` | Run `npm run db:up`, and open the app at `http://localhost:3000` or `http://localhost:3100`. Storage refuses other addresses |
| Login or sign-up does nothing | Start `npm run emulators`, then run `npm run db:seed` |
| `Could not create the sign-in users` | Start `npm run emulators` first |
