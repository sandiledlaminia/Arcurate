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
npm run db:up                # start PostgreSQL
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

> **After phase 2**, sign-up, set-up, activation, settings and employees work.
> Payroll and payslips return in phase 3. Leave, calendar, attendance and
> notifications return in phase 4, and photos and logos in phase 5. Until then
> those screens show errors or stay empty.

## Commands

| Command | What it does |
| --- | --- |
| `npm run db:up` / `npm run db:down` | Start or stop PostgreSQL. Your data is kept |
| `npm run db:generate` | Write a migration after you change `server/db/schema.ts` |
| `npm run db:migrate` | Apply new migrations |
| `npm run db:seed` | Add the made-up companies and users |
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
| `Could not create the sign-in users` | Start `npm run emulators` first |
