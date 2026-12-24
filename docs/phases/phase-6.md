# Phase 6: ready to host

Prepared on 24 December 2026. Nothing is online yet. You put it online by following
[the hosting guide](../HOSTING.md).

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `Dockerfile` | The recipe for the container | Cloud Run runs containers |
| `.dockerignore` | Lists what stays out of it | Keeps secrets out and the container small |
| `deploy/live.env.example` | A form for the live settings that are not secret | One place to fill in |
| `deploy/common.sh` | Checks the settings, and refuses the old project | Every script needs the same safety checks |
| `deploy/setup.sh` | Prepares the Google project and saves two keys | Many steps in one, with no key typed into a command |
| `deploy/database.sh` | Creates or updates the live tables | Makes the app's limited user correctly, which is easy to get wrong by hand |
| `deploy/deploy.sh` | Builds, uploads, starts and checks a version | The same steps every release |
| `deploy/cleanup-policy.json` | Deletes old containers, keeps the newest five | Storage costs money |

## Files changed

| File | Change | Why |
| --- | --- | --- |
| `next.config.ts` | Makes a small server bundle, and sends security instructions to the browser | Other websites cannot show Arcurate in a frame, and search engines skip the app |
| `server/config.ts` | Online, the database address must use `sslmode=verify-full` | Encrypts the connection and proves it is our database |
| `server/startup.ts` | Shows the real reason when the database cannot be reached | It printed the query, not the cause |
| `server/db/scripts/migrate.ts` | Signs in as the app when it finishes | A wrong password shows up before going online |
| `app/api/attendance/route.ts` | The old Firestore route is switched off online | It must never write to Firestore from the new app. The current mobile app does not use the new address |
| `package.json` | Removed `npm start` | It does not work with the container. Use `npm run dev` or the container |
| `.github/workflows/web-checks.yml` | Builds the container on every pull request | A broken recipe is found before release day |

## Choices made

| Choice | Reason |
| --- | --- |
| Netherlands, not Frankfurt as SAN-146 says | Cheaper price group, and Google lets us connect our own address there. The database is in Frankfurt, close by |
| You build on your own computer | No extra service, and no Google password stored in GitHub |
| At most 2 copies, asleep when unused | Keeps the bill small |
| The owner's database address is typed each time | It can change everything, so it is not stored with the app |

## What was tested

With made-up settings, a stand-in for Google, and a real container and database with
an encrypted connection:

- The app refuses to start with no encryption, an untrusted database, the owner's
  login, or a database that does not answer.
- With correct settings it starts in about a second and uses about 110 MB of memory.
- Requests with no login or a forged one are refused.
- The container holds no settings files, and the app cannot change its own code.
- The scripts refuse the old project, unsaved work and missing keys, and print no
  secrets.
- Google's own tool accepts every command in the scripts and the guide.

**Not tested**, because they need your accounts: the real Google project, Neon, sign-in
emails and the web address. Step 11 of the guide checks them.

## Linear

| Issue | State |
| --- | --- |
| SAN-146 | Prepared. Done once the app is online, the alert is set and the page times are written down. It still describes a demo in Frankfurt, so its text needs updating |
| SAN-140 | The Neon part is done after step 6 of the guide |
