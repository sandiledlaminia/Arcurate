import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => vi.unstubAllGlobals());

it("returns national holidays for a supported country and excludes regional entries", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
    { date: "2026-01-01", localName: "New Year", global: true, countryCode: "SZ" },
    { date: "2026-02-01", localName: "Regional", global: false, countryCode: "SZ" },
  ])));
  const response = await GET(new Request("https://example.test/api/holidays?country=SZ&year=2026"));
  expect(await response.json()).toEqual({ holidays: [{ date: "2026-01-01", name: "New Year" }] });
});

it("validates the country and Mauritius coverage before contacting providers", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  expect((await GET(new Request("https://example.test/api/holidays?country=XX&year=2026"))).status).toBe(400);
  expect((await GET(new Request("https://example.test/api/holidays?country=MU&year=2031"))).status).toBe(422);
  expect(fetcher).not.toHaveBeenCalled();
});

it("labels estimated Mauritius holidays", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "MU", year: 2026, holidays: [{ date: "2026-03-21", name: "Eid", estimated: true }] })));
  expect(await (await GET(new Request("https://example.test/api/holidays?country=MU&year=2026"))).json())
    .toEqual({ holidays: [{ date: "2026-03-21", name: "Eid (estimated)" }] });
});

it("surfaces invalid provider data instead of publishing an invalid holiday", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
    { date: "2026-02-31", localName: "Invalid", global: true, countryCode: "SZ" },
  ])));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect((await GET(new Request("https://example.test/api/holidays?country=SZ&year=2026"))).status).toBe(502);
  log.mockRestore();
});
