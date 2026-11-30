import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE, needsCompanySetup, parseAppearance } from "./appearance";

describe("company appearance", () => {
  it("preserves the original look for existing companies without settings", () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
  });

  it("reads a supported company color and corner style", () => {
    expect(parseAppearance({ color: "red", corners: "rounded" })).toEqual({
      color: "red", corners: "rounded",
    });
  });

  it("rejects malformed or unsupported settings", () => {
    expect(() => parseAppearance({ color: "red", corners: "round" })).toThrow();
    expect(() => parseAppearance({ color: "#ff0000", corners: "square" })).toThrow();
    expect(() => parseAppearance({})).toThrow();
  });

  it("only requires setup for newly registered companies without saved appearance", () => {
    expect(needsCompanySetup({ setupRequired: true }, false)).toBe(true);
    expect(needsCompanySetup({ setupRequired: true }, true)).toBe(false);
    expect(needsCompanySetup({}, false)).toBe(false);
  });
});
