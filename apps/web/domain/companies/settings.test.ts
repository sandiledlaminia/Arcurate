import { describe, expect, it } from "vitest";
import { companyProfileSchema, companySetupSchema, newCompanySchema } from "./company";
import { appearanceSchema, attendanceSettingsSchema, calendarSettingsSchema, leaveTypeSettingsSchema } from "./settings";

const ok = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) => schema.safeParse(value).success;

describe("settings carried over from firestore.rules", () => {
  it("accepts only known colors and corners, and no extra fields", () => {
    expect(ok(appearanceSchema, { color: "blue", corners: "rounded" })).toBe(true);
    expect(ok(appearanceSchema, { color: "pink", corners: "rounded" })).toBe(false);
    expect(ok(appearanceSchema, { color: "blue", corners: "round" })).toBe(false);
    expect(ok(appearanceSchema, { color: "blue", corners: "square", companyId: "x" })).toBe(false);
  });

  it("allows the holiday country to be empty, but not unknown", () => {
    const calendar = { weekStartsOn: 1, includeWeekendsInLeaveDayCount: true, countryCode: "" };
    expect(ok(calendarSettingsSchema, calendar)).toBe(true);
    expect(ok(calendarSettingsSchema, { ...calendar, countryCode: "US" })).toBe(false);
    expect(ok(calendarSettingsSchema, { ...calendar, weekStartsOn: 2 })).toBe(false);
  });

  it("checks the attendance schedule", () => {
    const schedule = { startTime: "08:00", workdays: [1, 2, 3], dailyHours: 7.35 };
    expect(ok(attendanceSettingsSchema, schedule)).toBe(true);
    for (const change of [
      { startTime: "24:00" }, { startTime: "8:00" }, { workdays: [] }, { workdays: [7] },
      { workdays: [1, 1] }, { dailyHours: 0 }, { dailyHours: 24.5 }, { dailyHours: 7.123 },
    ]) {
      expect(ok(attendanceSettingsSchema, { ...schedule, ...change })).toBe(false);
    }
  });

  it("requires true or false for leave types", () => {
    expect(ok(leaveTypeSettingsSchema, { sickEnabled: true, otherEnabled: false })).toBe(true);
    expect(ok(leaveTypeSettingsSchema, { sickEnabled: "yes", otherEnabled: false })).toBe(false);
  });
});

describe("companies", () => {
  it("trims the name and refuses an empty or very long one", () => {
    expect(newCompanySchema.parse({ name: "  Sibane  " })).toEqual({ name: "Sibane" });
    expect(ok(newCompanySchema, { name: "   " })).toBe(false);
    expect(ok(newCompanySchema, { name: "x".repeat(121) })).toBe(false);
  });

  it("requires a supported country at set-up", () => {
    expect(ok(companySetupSchema, { color: "red", corners: "square", countryCode: "SZ" })).toBe(true);
    expect(ok(companySetupSchema, { color: "red", corners: "square", countryCode: "" })).toBe(false);
  });

  it("does not let a profile change include anything else", () => {
    const profile = { name: "Sibane", contactEmail: "", contactPhone: "", address: "" };
    expect(ok(companyProfileSchema, profile)).toBe(true);
    expect(ok(companyProfileSchema, { ...profile, ownerUid: "someone" })).toBe(false);
    expect(ok(companyProfileSchema, { ...profile, address: "x".repeat(501) })).toBe(false);
  });
});
