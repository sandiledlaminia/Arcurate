import { afterEach, expect, it, vi } from "vitest";
import { resendSender } from "./resend";

afterEach(() => vi.unstubAllGlobals());

const email = { id: "email-1", to: "a@example.test", subject: "S", text: "T", html: "<p>T</p>" };
const sender = resendSender({ apiKey: "secret-key", from: "Arcurate <no-reply@example.test>" });

it("sends one email, with an ID that stops duplicates", async () => {
  const fetch = vi.fn(async () => Response.json({ id: "1" }));
  vi.stubGlobal("fetch", fetch);
  await sender.send(email);
  const [url, request] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.resend.com/emails");
  expect(request.headers).toMatchObject({ Authorization: "Bearer secret-key", "Idempotency-Key": "email-1" });
  expect(JSON.parse(String(request.body))).toEqual({
    from: "Arcurate <no-reply@example.test>", to: ["a@example.test"], subject: "S", text: "T", html: "<p>T</p>",
  });
});

it("reports a refusal without the key or the address", async () => {
  vi.stubGlobal("fetch", async () => new Response("a@example.test is blocked", { status: 429 }));
  await expect(sender.send(email)).rejects.toThrow(/^Resend replied 429\.$/);
});
