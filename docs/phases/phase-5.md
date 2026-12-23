# Phase 5: file storage

Profile photos, company logos and leave documents work again. The files go to
storage that speaks S3: Cloudflare R2 when hosted, and a stand-in on your
computer. The database only keeps each file's details.

## How an upload works

1. The browser tells the server what it wants to upload.
2. The server checks who is asking, then returns a link that works for five
   minutes. It only accepts a file of that exact type and size.
3. The browser sends the file straight to storage, into an `incoming/` folder.
4. The server looks at how the file really starts. A web page renamed to
   `note.pdf` is refused.
5. The server copies the file to its final place. The upload link cannot reach
   that place, so nobody can swap the file after it was checked.

Large files never pass through the app's server, which keeps hosting cheap.

## How a file is opened

Files are private. The server makes a signed link for people who may see a file:

- photos and logos: up to two hours, so pages can show them
- leave documents: one minute, only for the owner, HR and the employee who sent it

Anyone holding a link can use it until it expires, so do not share one.

## Files added

Paths are inside `apps/web`.

| File | What it does | Why it is needed |
| --- | --- | --- |
| `domain/files/files.ts` | Allowed types, sizes and daily limits, and recognises real file types | One set of rules for the browser and the server |
| `server/files/storage.ts` | Lists what the app needs from storage | Another provider can replace R2 |
| `server/files/s3-storage.ts` | Does it with S3 | The only file that knows how R2 works |
| `server/files/files.ts` | Permissions, checking, linking and tidying up | |
| `server/files/check-storage.ts` | Tests a real bucket | Finds setup mistakes before users do |
| `app/api/v1/files` and the routes below it | Start, finish and open. See the [API guide](../API.md#files) | |
| `lib/upload.ts` | Sends a file from the browser | Three screens share it |
| `domain/files/files.test.ts` | Tests the rules | |
| `tests/files.db.test.ts` | Tests every role, fake files, swapped files and other companies against real storage | |
| `docs/R2-SETUP.md` | Steps for your Cloudflare account | |

## Files changed

| File | Change |
| --- | --- |
| `docker-compose.yml` | `npm run db:up` also starts the storage stand-in |
| `.env.example`, `vitest.config.mts` | Four new `STORAGE_` settings |
| `server/config.ts` and its test | Local work must use local storage. Hosted storage must be encrypted |
| `package.json` | Adds `aws4fetch`, which signs links, and `storage:check` |
| `server/employees/employees.ts`, `server/companies/companies.ts`, `server/attendance/summary.ts`, `app/api/v1/me` | Return photo and logo links |
| `domain/leave/leave.ts`, `server/leave/leave.ts` | A request can have a document |
| `app/dashboard/employees`, `app/dashboard/settings` | Upload photos and logos |
| `app/dashboard/leave`, `app/portal/leave` | Send and download documents |
| `hooks/useApi.ts` | Reloads the company every 30 minutes, so the logo link stays fresh |
| `server/auth/verify-token.emulator.test.ts` | Gives the new settings |

Removed: `lib/leave-attachments.ts`. Its rules are in `domain/files/files.ts`.

## Not included

- **Changing a photo later.** The app has never had a screen for it. The API
  already allows it.
- **Virus scanning.** The server checks a file's type, not whether it is safe.
  Leave documents always download and never open inside the app.
- **Old files.** Nothing was copied from Firebase Storage.

## Try it yourself

Run `npm run db:up` again to start the storage, then restart `npm run dev`. See
[local setup](../LOCAL-SETUP.md).

1. As `owner@sibane.example.test`, open Settings and add a company logo.
2. Open Users and add an employee with a photo.
3. As `employee@sibane.example.test`, send a leave request with a PDF.
4. As `hr@sibane.example.test`, open Leave & Day Offs and download it.
5. Rename any text file to `test.pdf` and try to send it. It is refused.

## Linear

| Issue | State after this phase |
| --- | --- |
| SAN-62 | Code done. The R2 bucket is yours to create, see [R2 setup](../R2-SETUP.md) |
| SAN-148 | Its last part, leave documents, is done |
