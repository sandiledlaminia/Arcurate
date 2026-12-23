# Setting up Cloudflare R2

R2 stores uploaded files for the hosted app. **You do not need it to work on
your own computer**, where `npm run db:up` starts a stand-in. Do these steps
before phase 6 puts the demo online.

## What it costs

Checked on Cloudflare's [pricing page](https://developers.cloudflare.com/r2/pricing/)
on 24 December 2026.

| | Free each month | After that |
| --- | --- | --- |
| Storage | 10 GB | $0.015 per GB, rising to $0.0185 in 2027 |
| Uploads and copies | 1 million | $4.50 per million |
| Downloads | 10 million | $0.36 per million |
| Data sent out | Free | Free |

The free amount only covers **Standard** storage, so keep that choice. Each
upload in Arcurate counts as two uploads, because the file is copied once it has
been checked.

## 1. Turn on R2

1. Log in to the [Cloudflare dashboard](https://dash.cloudflare.com).
2. Open **Storage & databases > R2 > Overview**.
3. Complete the checkout.

## 2. Create a private bucket

1. Create a bucket called `arcurate-demo`.
2. Under **Location**, choose **Western Europe**. The demo will run in Frankfurt,
   and R2 has no location in Africa.
3. Keep the **Standard** storage class.
4. Leave public access **off**. Files must only open through Arcurate's links.

Use a separate bucket and key for the live app later.

## 3. Let the web app reach it

In the bucket's **Settings**, find **CORS Policy** and choose **Add CORS
policy**. On the **JSON** tab, paste this with your own web address. Use no slash
at the end.

```json
[
  {
    "AllowedOrigins": ["https://your-demo-address"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

You will know the address after phase 6. Until then, use `http://localhost:3000`.

## 4. Delete unfinished uploads

In **Settings**, find **Object Lifecycle Rules** and choose **Add rule**:

- Prefix: `incoming/`
- Action: delete objects after 1 day

**Check the prefix.** Without it, the rule would delete every file. Keep the
default rule that is already there.

## 5. Create a key

1. On the R2 page, under **Account Details**, choose **Manage** next to **API
   Tokens**.
2. Create an **Account API token** with **Object Read and Write**, limited to the
   `arcurate-demo` bucket.
3. Copy the **Access Key ID** and **Secret Access Key**. The secret is shown only
   once.

Never put the secret in a chat, an email or Git.

## 6. Test it

Create `apps/web/.env.r2`. Git ignores this file.

```
STORAGE_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
STORAGE_BUCKET=arcurate-demo
STORAGE_ACCESS_KEY_ID=...
STORAGE_SECRET_ACCESS_KEY=...
```

Then, from `apps/web`:

```bash
npm run storage:check -- .env.r2 http://localhost:3000
```

The last part is the address you allowed in step 3. The command uploads one tiny
made-up file, checks the rules and removes it. Every line should say `ok`.

Do not copy these values into `.env.local`. The app refuses to use real storage
when it runs on your computer.
