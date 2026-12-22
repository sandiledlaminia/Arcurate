import { describe, expect, it } from "vitest";
import {
  createDefaultPayrollSettings,
  parsePayrollSettings,
  serializePayrollSettings,
  validatePayrollSettings,
} from "./settings";

describe("payroll settings", () => {
  it("round-trips the four-band defaults through the saved document shape", () => {
    const defaults = createDefaultPayrollSettings();
    expect(parsePayrollSettings(serializePayrollSettings(defaults))).toEqual(
      defaults
    );
  });

  it("replaces legacy example settings with the new defaults", () => {
    expect(parsePayrollSettings({ schemaVersion: 1 })).toEqual(
      createDefaultPayrollSettings()
    );
  });

  it("rejects tax brackets that are not in increasing order", () => {
    const settings = createDefaultPayrollSettings();
    settings.paye.brackets[1].upTo = settings.paye.brackets[0].upTo;
    expect(validatePayrollSettings(settings)).toMatch(/increasing/);
  });

  it("rejects rates above 100 percent", () => {
    const settings = createDefaultPayrollSettings();
    settings.employeeContribution.rate = 1.01;
    expect(validatePayrollSettings(settings)).toMatch(/between 0% and 100%/);
  });

  it("does not silently replace malformed saved settings with defaults", () => {
    expect(() => parsePayrollSettings({ schemaVersion: 3 })).toThrow(
      /unsupported format/
    );
    expect(() => parsePayrollSettings({ schemaVersion: 2 })).toThrow(
      /invalid/
    );
  });
});
