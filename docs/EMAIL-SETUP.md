# Setting up email for arcurate.app

You need two services, because sending and receiving are separate jobs.

| Job | Service | Example |
| --- | --- | --- |
| **Receive** what people write to you | Cloudflare Email Routing | A client writes to `support@arcurate.app` and it arrives in your normal inbox |
| **Send** emails from the app | Resend | The app sends an invitation from `no-reply@arcurate.app` |

Resend does not give you an inbox. Email Routing gives you no inbox either: it
forwards to one you already have.

## What it costs

Checked on 24 December 2026.

| | Free | After that |
| --- | --- | --- |
| [Email Routing](https://developers.cloudflare.com/dns/manage-dns-records/how-to/email-records/) | Forwarding is free | |
| [Resend](https://resend.com/pricing) | 3,000 emails a month, **at most 100 a day**, 3 domains | $20 a month for 50,000, with no daily limit |

Watch the daily limit. It covers every company together, and the sign-in emails in
step 5. The app also stops each company at 50 a day. When a limit is reached, the
screen says so and the link can still be copied.

## Step 1: Receive email

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), open **Compute >
   Email Service > Email Routing**.
2. Add your normal email address as a **destination address**. Open the email
   Cloudflare sends you and confirm it.
3. Choose **Onboard Domain**, then `arcurate.app`. Cloudflare adds the records
   itself. Select **Done**.
4. Add a routing rule for each address, all going to your normal inbox:

| Address | Use |
| --- | --- |
| `hello@arcurate.app` | The landing page |
| `support@arcurate.app` | Clients who need help |
| `privacy@arcurate.app` | Data questions, and your Data Processing Agreements |

5. From a **different** email account, write to `hello@arcurate.app` and check that
   it arrives. Look in spam too.

## Step 2: Let Resend send for your domain

1. Sign up at [resend.com](https://resend.com) and turn on two-step login.
2. Open **Domains > Add Domain** and enter `arcurate.app`.
3. If you can choose a region, pick **Ireland (eu-west-1)**.
4. Choose the automatic Cloudflare setup and approve it. It adds records named
   `send` and `resend._domainkey`. They do not clash with step 1, which uses the
   main domain.
5. Wait until the domain says **Verified**. This is usually minutes, but can take
   up to 72 hours.

If you add the records by hand, copy them exactly from Resend and set them to
**DNS only**, not proxied.

## Step 3: Protect your name

This record tells other mail services how to treat fake emails that pretend to be
from you. In Cloudflare, open the domain, then **DNS > Records > Add record**:

| Type | Name | Content |
| --- | --- | --- |
| TXT | `_dmarc` | `v=DMARC1; p=none;` |

If a `_dmarc` record already exists, keep it and do not add a second one.

`p=none` only watches. Once your emails have arrived well for a few weeks, change
it to `p=quarantine`, which sends fakes to spam.

## Step 4: Create the key for the app

1. In Resend, open **API Keys > Create API Key** and name it `arcurate-live-app`.
2. Choose **Sending access**, and only the `arcurate.app` domain.
3. Save it in your password manager. It is shown once.

Never put the key in a chat, an email, a screenshot or Git. Do not put it on your
computer's `.env.local` either: local testing must never email real people.

The live app needs three settings. The [hosting guide](HOSTING.md) shows you where they go:

| Setting | Value |
| --- | --- |
| `APP_URL` | `https://portal.arcurate.app` |
| `EMAIL_FROM` | `Arcurate <no-reply@arcurate.app>` |
| `RESEND_API_KEY` | The key you just made |

On your computer, emails are never sent. They appear in the window running
`npm run dev`. The app refuses to start there if it finds a Resend key.

## Step 5: The sign-in emails

"Confirm your email" and "Forgot password" messages are sent by Firebase, not by our code. Firebase can
send them through Resend, so they come from your domain too. Do this
on the live Firebase project, in step 9 of the [hosting guide](HOSTING.md).

In the Firebase console, open **Authentication > Templates > SMTP settings**:

| Setting | Value |
| --- | --- |
| Sender address | `no-reply@arcurate.app` |
| Server | `smtp.resend.com` |
| Port and security | `587` with STARTTLS, or `465` with SSL |
| Username | `resend` |
| Password | A second Resend key, named `arcurate-firebase` |

Then sign up with an address you own and check that the email arrives.

## If something goes wrong

| If you see | Do this |
| --- | --- |
| Cloudflare error 2008, "Non-Cloudflare MX records exist" | Another service receives email for the domain. Remove its MX records first |
| Resend stays on "Pending" | Compare each record with Resend, and check that it is DNS only |
| Emails land in spam | Normal for a new domain at first. Check that Resend says Verified and that step 3 is done |
