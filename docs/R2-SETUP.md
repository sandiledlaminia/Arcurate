# Setting up Cloudflare R2 for the live app

R2 is where the live app keeps uploaded files: profile photos, company logos and
leave documents.

There is one online app, the live one. There is no separate demo. You teach
clients with a **training company** inside the live app, so this guide creates
one bucket and one key.

| Where | Storage | Data |
| --- | --- | --- |
| Your computer | A stand-in, started by `npm run db:up` | Made-up |
| The live app | R2, set up here | Real clients, and your training company |

**Your computer never uses R2.** The app refuses to start if you try, so local
testing cannot touch a client's files.

## Words used here

- **Bucket:** a named box in R2 that holds files.
- **Key:** a username and password for the app, not for a person. It has two
  parts: an *access key ID* and a *secret access key*.
- **CORS:** a list of web addresses that may talk to the bucket from a browser.

## What you need

- About 20 minutes, a Cloudflare account and your card.
- The app's web address. This guide uses `https://portal.arcurate.app`. The site does not
  need to be online yet, so you can do every step today.

## What it costs

Checked on Cloudflare's [pricing page](https://developers.cloudflare.com/r2/pricing/)
on 24 December 2026.

| | Free each month | After that |
| --- | --- | --- |
| Storage | 10 GB | $0.015 per GB, rising to $0.0185 in 2027 |
| Uploads and copies | 1 million | $4.50 per million |
| Downloads | 10 million | $0.36 per million |
| Data sent out | Free | Free |

10 GB holds about 2,000 files of the largest size allowed (5 MB). Your training
company's files count too.

## Step 1: Turn on R2

1. Log in to the [Cloudflare dashboard](https://dash.cloudflare.com).
2. Turn on two-step login for your account, if it is off. This account will
   protect clients' documents.
3. Open **Storage & databases > R2 > Overview**.
4. Complete the checkout with your card.

## Step 2: Create the bucket

1. Choose **Create bucket** and name it `arcurate-live`.
2. Under **Location**, choose **Western Europe**. R2 has no location in Africa.
3. Keep the **Standard** storage class. The free amount only covers Standard.
4. Leave public access **off**. This matters most: with it on, anyone could open
   a client's leave documents.

The files will be stored outside Eswatini. Get legal advice about that before you
add a client's real employees.

## Step 3: Allow your web address

1. Open the bucket, then **Settings**.
2. Under **CORS Policy**, choose **Add CORS policy**, then the **JSON** tab.
3. Paste this:

```json
[
  {
    "AllowedOrigins": ["https://portal.arcurate.app"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Choose **Save**.

This is the app's address. The landing page at `https://arcurate.app` never touches
the bucket, so leave it out. If the app ever moves, change it here too. Write it exactly as the browser shows it, with `https://` and **no slash
at the end**. Do not add `http://localhost:3000`, and do not use `*`, which means
"any website".

## Step 4: Clean up unfinished uploads

A new upload waits in a folder called `incoming/` until the app has checked it.
This rule removes any that were never finished.

1. In **Settings**, under **Object Lifecycle Rules**, choose **Add rule**.
2. Set the prefix to `incoming/`.
3. Choose to delete objects after **1 day**, then save.

> **Check the prefix before you save.** If it is empty, the rule deletes every
> client's files after a day.

Keep the default rule that is already there.

## Step 5: Create the key

1. Go back to the R2 page. Under **Account Details**, choose **Manage** next to
   **API Tokens**.
2. Choose **Create Account API token** and name it `arcurate-live-app`.
3. Under **Permissions**, choose **Object Read and Write**.
4. Limit it to the `arcurate-live` bucket only.
5. Create it, then save the **Access Key ID** and **Secret Access Key** in a
   password manager. The secret is shown only once. Cloudflare also shows a **Token
   value** at the top of that page. Ignore it: the app does not use it.

Never put the secret in a chat, an email, a screenshot or Git. If it ever leaks,
delete the token on the same page and create a new one.

## Step 6: Test it

1. Create a file called `.env.r2` in `apps/web`. Git ignores it.

```
STORAGE_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
STORAGE_BUCKET=arcurate-live
STORAGE_ACCESS_KEY_ID=paste the access key ID
STORAGE_SECRET_ACCESS_KEY=paste the secret access key
```

2. From `apps/web`, run this:

```bash
npm run storage:check -- .env.r2 https://portal.arcurate.app
```

It uploads one tiny made-up file, checks the rules and removes it. No client file
is touched. Every line should say `ok`, ending with `Storage is ready.`

3. Delete `.env.r2`. Your password manager has the key. The
   [hosting guide](HOSTING.md) shows you where the live app keeps it.

| If you see | Do this |
| --- | --- |
| `accepts the right file` fails with 403 | Check both parts of the key, and that it has Object Read and Write |
| `accepts the right file` fails with 404 | Check the bucket name |
| `keeps files private` fails | Turn off public access (step 2) |
| `lets https://... use PUT` fails | Compare the address with step 3, letter by letter. Wait 30 seconds and try again |

## Your training company

The live app needs its own test accounts. The ones on your computer, such as
`owner@sibane.example.test`, stay there for two reasons:

- Their password is written in the code, so anyone who sees the code could log in.
- `example.test` addresses cannot receive the email that employees must confirm.

Instead, once the app is live:

1. Sign up as a new company with a clear name, such as "Arcurate Training".
2. Open **Settings > My account** and copy the company ID.
3. From `apps/web`, run `deploy/database.sh training <company ID>`. See the
   [hosting guide](HOSTING.md). Do this before you finalise any payroll.
4. Open **Team** and invite an HR and a payroll account. Send yourself the links.
5. Use email addresses you own, each with its own strong password. One email can
   only have one role.
6. Only use made-up people, photos and documents.

Step 3 lets this one company finalise payroll before the tax rates are verified.
Every page shows a yellow banner, and every payslip says **TRAINING ONLY**. Real
clients still have to wait for verified rates.

Your training company and your clients cannot see each other's records or files.
The database keeps every company apart, and the tests check it.
