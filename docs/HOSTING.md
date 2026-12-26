# Putting portal.arcurate.app online

Follow the steps in order the first time. Later releases only need
[Releasing a change](#releasing-a-change). Set aside about two hours, plus up to a
day of waiting for the web address in step 8.

## What runs where

| Part | Where | What it does |
| --- | --- | --- |
| The app and its API | One Docker container on Google Cloud Run, Netherlands | Shows the pages and answers requests. Sleeps when nobody is using it |
| The database | Neon, Frankfurt | Companies, employees, payroll, leave, attendance |
| Uploaded files | Cloudflare R2 | Photos, logos, leave documents |
| Sign-in | Firebase | Passwords and "confirm your email" |
| Emails | Resend | Invitations and sign-in emails |
| Landing page | Cloudflare, a separate project | `arcurate.app` |

The container holds no client data. Replacing it with a new version never touches
the database or the files.

## What it costs

Prices checked on 24 December 2026. A quiet app with one training company should
stay free or cost a few cents a month.

| | Free each month | Watch out for |
| --- | --- | --- |
| Cloud Run | 180,000 processor-seconds and 2 million requests | We allow 2 copies at most, so the bill cannot run away |
| Container storage | 0.5 GB | About $0.10 per GB after that. Old versions are deleted for you |
| Secret Manager | 6 saved values | We use 3. Each replaced value counts until you destroy it |
| Neon | 100 hours of work and a small database | It **stops** when used up. It does not charge you |
| Firebase sign-in | Email and password sign-in | Text message sign-in costs money. We do not use it |

## Step 1: Create the Firebase project

Firebase and Google Cloud share one project, so this makes both.

> Do not use `ebox-d9faa`. The mobile app still uses it until phase 7. The scripts
> refuse to touch it.

1. Open the [Firebase console](https://console.firebase.google.com) and choose to
   create a project. Name it `Arcurate`.
2. Under the name, edit the project ID to something like `arcurate-live`. It can
   never be changed. Write it down.
3. Leave Google Analytics **off**.
4. Open **Authentication > Get started > Sign-in method** and turn on
   **Email/Password** only.
5. Open **Authentication > Settings > Authorized domains** and add
   `portal.arcurate.app`.
6. In **Authentication > Settings > Password policy**, require at least 8
   characters, a capital letter, a small letter, a number and a symbol. Choose
   **Require enforcement**. If you change this rule, also change the words in
   `apps/web/lib/sign-in-errors.ts`.
7. Open **Project settings > General > Your apps**, add a **Web app**, and name it
   `Arcurate portal`. Leave Firebase Hosting unticked. Keep the values it shows for
   step 5.

## Step 2: Turn on billing and set the alert

1. In [Google Cloud billing](https://console.cloud.google.com/billing), add your card
   and link the new project.
2. Open **Budgets & alerts > Create budget**. Choose the project and an amount of
   **$5**, with emails at 50%, 90% and 100%.

The alert sends an email. It does **not** stop charges.

## Step 3: Create the database

1. Sign up at [neon.com](https://neon.com) and turn on two-step login.
2. Create a project named `arcurate-live`: **PostgreSQL 17**, region **AWS Europe
   Central 1 (Frankfurt)**. Leave Neon Auth off.
3. Choose **Connect**, show the password, and save the connection string in your
   password manager. This is the **owner** login. It can change everything.

> Do not create a user in Neon yourself. Users made in its console can read every
> company's data. Our script makes the correct, limited user.

## Step 4: Install Google's command tool

On this computer:

```bash
sudo snap install google-cloud-cli --classic
gcloud auth login
```

Sign in with the account that owns the project.

## Step 5: Fill in the settings

```bash
cd apps/web
cp deploy/live.env.example .env.live
```

Open `.env.live` and fill in the empty lines. Nothing in it is secret, and Git
ignores it.

## Step 6: Prepare Google and the database

Have your password manager open. Nothing shows on screen while you paste.

```bash
deploy/setup.sh
deploy/database.sh
```

- `setup.sh` asks for the R2 secret access key and the Resend key
  `arcurate-live-app`. It puts them in Google Secret Manager, which only the app
  can read.
- `database.sh` asks for the Neon connection string from step 3. It creates the
  tables and the app's own limited user, with a password nobody needs to know.

Both end with `Next:` and the next command. If one stops halfway, fix what it says
and run it again.

## Step 7: Put the app online

```bash
deploy/deploy.sh
```

It builds the container here, uploads it and starts it. It ends with
`Version ... is online at https://arcurate-web-....run.app`. Open that address and
check that the login page appears. Do not sign up yet: photos and emails need the real
address.

## Step 8: Connect portal.arcurate.app

1. Show Google that you own the domain. Use the same Google account as in step 4:

```bash
gcloud domains verify arcurate.app
```

   If Search Console already lists `arcurate.app` for that account, this is done.

2. Connect the address. Replace `YOUR_PROJECT_ID`:

```bash
gcloud beta run domain-mappings create --project=YOUR_PROJECT_ID \
  --region=europe-west4 --service=arcurate-web --domain=portal.arcurate.app
```

3. It prints the DNS record you need. In Cloudflare, open **DNS > Records > Add
   record**:

| Type | Name | Target | Proxy |
| --- | --- | --- | --- |
| CNAME | `portal` | `ghs.googlehosted.com` | **DNS only** (grey cloud) |

   With the orange cloud on, Google cannot create the certificate.

4. Wait. The certificate often takes under an hour, but can take a day. Until then
   the browser shows a security error.

Google calls this feature a preview and warns that it can add delay. If it is
too slow, the replacement is a Google load balancer, which costs roughly $18 or more a
month. Measure first, in step 11.

## Step 9: Make sign-in emails come from your domain

Follow [step 5 of the email guide](EMAIL-SETUP.md#step-5-the-sign-in-emails) in the
**new** Firebase project. Make a second Resend key for it, named
`arcurate-firebase`.

Those emails have links, and at first the links open a plain Google page. Once the app is
online, make them open our own page instead:

```bash
deploy/email-links.sh
```

`deploy/email-links.sh undo` goes back to Google's page.

## Step 10: Create your training company

1. On `https://portal.arcurate.app`, sign up as "Arcurate Training" with an email you
   own.
2. Copy the company ID from **Settings > My account**.
3. Mark it as a training company **before you add people**:

```bash
deploy/database.sh training PASTE_THE_COMPANY_ID
```

4. Reload. A yellow training banner appears on every page.

More in [your training company](R2-SETUP.md#your-training-company).

## Step 11: Check everything

Use made-up data in the training company.

- [ ] The "confirm your email" message arrives, from `no-reply@arcurate.app`
- [ ] "Forgot your password?" sends an email that works
- [ ] A team invitation arrives, and its link opens `portal.arcurate.app`
- [ ] A company logo and a profile photo upload and appear
- [ ] A payroll can be finalised, and the payslip PDF shows the logo and
      **TRAINING ONLY**
- [ ] A second company that you sign up cannot see any of it
- [ ] The first visit after 30 quiet minutes is quick enough. Measure it, then run it
      again for a normal visit, and write both times in SAN-146:

```bash
curl -s -o /dev/null -w '%{time_total} seconds\n' https://portal.arcurate.app/login
```

Then tell Claude the app is live, so the landing page buttons can point to it.

## Releasing a change

1. Commit your work. The script refuses to release unsaved changes.
2. If `apps/web/server/db/migrations` changed, run `deploy/database.sh`. The deploy
   script asks if you forgot.
3. Run `deploy/deploy.sh`.

If the new version cannot start, Google keeps the old one online.

## Going back

List the versions, then send everyone to an older one:

```bash
gcloud run revisions list --project=YOUR_PROJECT_ID --region=europe-west4 --service=arcurate-web
gcloud run services update-traffic arcurate-web --project=YOUR_PROJECT_ID \
  --region=europe-west4 --to-revisions=REVISION_NAME=100
```

New releases stay hidden after this. Once it is fixed, deploy and then run the second
command with `--to-latest` in place of `--to-revisions=...`.

This changes the code only. The database stays as it is.

## If something goes wrong

Read the app's messages first. It says plainly why it will not start:

```bash
gcloud run services logs read arcurate-web --project=YOUR_PROJECT_ID --region=europe-west4 --limit=50
```

| If you see | Do this |
| --- | --- |
| `ETIMEDOUT` or `i/o timeout` while building or uploading | Your internet connection dropped. Run `deploy/deploy.sh` again. It keeps what it already downloaded |
| `Missing or invalid settings` | Correct the named line in `.env.live`, then deploy |
| `password authentication failed` | The Neon connection string is wrong, or its password was reset. Copy it again |
| `auth/unauthorized-domain` | Add the address in step 1, part 5 |
| Uploads fail but everything else works | See [uploads do not work](#uploads-do-not-work) |
| Saving fails but reading works | The app's account may lack its Firebase permission. Run `deploy/setup.sh` again |
| A key leaked | Make a new one, run `deploy/setup.sh` and paste it, commit, deploy, then delete the old key |

### Uploads do not work

From `apps/web`, run `deploy/storage.sh` and press Enter. It sends one tiny made-up file
with the saved key and removes it again.

| If you see | Do this |
| --- | --- |
| `FAIL accepts the right file` with 403 | The saved secret is wrong, or the key may only read. Make a new key, below |
| `FAIL lets https://... use PUT` | Check the web address in [the R2 guide, step 3](R2-SETUP.md) |
| `Storage is ready.` | The key is fine. If you just saved it, run `deploy/deploy.sh` so the app picks it up |

To make a new key:

1. Follow [step 5 of the R2 guide](R2-SETUP.md#step-5-create-the-key).
2. Put the new **Access Key ID** in `.env.live`. Git ignores that file.
3. Run `deploy/storage.sh` and paste the new **Secret Access Key**. It is only saved if it works.
4. Run `deploy/deploy.sh`, then delete the old key in Cloudflare.

## Before your first real client

The training company can run without these. A real client cannot.

- [ ] **Backups.** Neon's free plan only goes back 6 hours. Move to a paid plan with 7
      days, and practise one restore
- [ ] **Limits on sign-ups and requests.** Today nothing stops a script from making
      many companies
- [ ] **Data Processing Agreements.** Accept one with Google, Neon, Cloudflare and
      Resend, and have one ready for each client to sign
- [ ] **Legal advice** on keeping Eswatini employees' data in Europe
- [ ] **Verified rates.** Until then the app refuses to finalise real payroll
- [ ] **Phase 7**, so the mobile app uses the same data
