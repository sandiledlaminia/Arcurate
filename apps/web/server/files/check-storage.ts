// Tests file storage for real: npm run storage:check -- .env.r2 https://your-app
// The first value is the settings file. The second is the web address the app
// is opened from. It uploads one tiny made-up file and removes it again.

import { storageSettings, toStorageConfig } from "../config";
import { createS3Storage } from "./s3-storage";

const [settingsFile = ".env.local", origin = "http://localhost:3000"] = process.argv.slice(2);
const TYPE = "application/pdf";
const BODY = "%PDF-1.7 Arcurate storage check";

let failures = 0;
function report(passed: boolean, what: string, fix: string) {
  console.log(`${passed ? "ok  " : "FAIL"} ${what}${passed ? "" : `\n     ${fix}`}`);
  if (!passed) failures++;
}

async function main() {
  process.loadEnvFile(settingsFile);
  const parsed = storageSettings.safeParse(process.env);
  if (!parsed.success) {
    // Names only. The values are secrets.
    const names = parsed.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Missing or invalid in ${settingsFile}: ${names.join(", ")}`);
  }
  const config = toStorageConfig(parsed.data);
  const storage = createS3Storage(config);
  const id = crypto.randomUUID();
  const [incoming, final] = [`incoming/check/${id}`, `check/${id}`];

  const link = await storage.uploadLink(incoming, { contentType: TYPE, sizeBytes: BODY.length });
  const send = async (body: string, type = TYPE) =>
    (await fetch(link, { method: "PUT", headers: { "Content-Type": type }, body })).status;

  try {
    report(await send(`${BODY}!`) === 403, "refuses a file of a different size", "The link must protect Content-Length.");
    report(await send(BODY, "text/html") === 403, "refuses a file of a different type", "The link must protect Content-Type.");
    const sent = await send(BODY);
    report(sent === 200, "accepts the right file", `It answered ${sent}. Check the endpoint, the bucket name and that the key may read and write.`);

    const found = await storage.inspect(incoming);
    report(found?.sizeBytes === BODY.length, "reads the file back", "The key needs permission to read.");
    if (found) await storage.copy(incoming, final, found.version);
    const image = await fetch(await storage.imageLink(final, TYPE));
    report(await image.text() === BODY, "opens a copied file through a link", `It answered ${image.status}.`);
    const open = await fetch(`${config.endpoint}/${config.bucket}/${final}`);
    report(open.status >= 400, "keeps files private without a link", "Turn off public access for this bucket.");

    for (const method of ["PUT", "GET"]) {
      const reply = await fetch(link, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": method,
          ...(method === "PUT" ? { "Access-Control-Request-Headers": "content-type" } : {}),
        },
      });
      const allowed = reply.headers.get("access-control-allow-origin");
      report(reply.ok && (allowed === origin || allowed === "*"), `lets ${origin} use ${method}`, "Add this address to the bucket's CORS policy.");
    }
  } finally {
    await Promise.allSettled([storage.remove(incoming), storage.remove(final)]);
  }
}

main()
  .then(() => {
    console.log(failures ? `\n${failures} check(s) failed.` : "\nStorage is ready.");
    process.exitCode = failures ? 1 : 0;
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
