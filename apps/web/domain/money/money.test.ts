import { describe, expect, it } from "vitest";
import { COUNTRIES } from "../countries/countries";
import { currencyStep, formatMoney, parseMoney } from "./money";

describe("money", () => {
  it("shows Eswatini amounts as the screens always have", () => {
    expect(formatMoney(123_456_789, "SZL")).toBe("E 1,234,567.89");
    expect(formatMoney(0, "SZL")).toBe("E 0.00");
  });

  it("does not assume two decimals", () => {
    expect(formatMoney(150_000, "KMF")).toBe("CF 150,000");
    expect(parseMoney("150000", "KMF")).toBe(150_000);
    expect(currencyStep("KMF")).toBe("1");
    expect(currencyStep("SZL")).toBe("0.01");
  });

  it("reads typed amounts exactly", () => {
    expect(parseMoney("10000.55", "SZL")).toBe(1_000_055);
    expect(parseMoney("19.99", "SZL")).toBe(1_999);
    expect(parseMoney("0", "SZL")).toBe(0);
  });

  it.each(["", " ", "abc", "-1", "1e30", "Infinity"])("refuses %j", (text) => {
    expect(parseMoney(text, "SZL")).toBeNull();
  });
});

describe("the country list", () => {
  it("has 16 SADC countries, each with a real time zone and currency", () => {
    expect(new Set(COUNTRIES.map((country) => country.code)).size).toBe(16);
    for (const country of COUNTRIES) {
      expect(() => new Intl.DateTimeFormat("en", { timeZone: country.timeZone })).not.toThrow();
      expect(country.currency).toMatch(/^[A-Z]{3}$/);
    }
  });
});
