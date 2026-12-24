import { describe, expect, it } from "vitest";
import { employeeChangesSchema, newEmployeeSchema, newPayItemSchema } from "./employee";
import { termsHistory, termsOn } from "./terms";

const employee = {
  fullName: " Nomsa Example ", email: " Nomsa@Example.TEST ", idNumber: "FAKE-1",
  jobTitle: "Driver", startDate: "2026-01-05", basicSalaryMinor: 1_000_000,
};

describe("employees", () => {
  it("tidies names and emails", () => {
    expect(newEmployeeSchema.parse(employee)).toMatchObject({ fullName: "Nomsa Example", email: "nomsa@example.test" });
  });

  it.each([
    { fullName: " " }, { email: "not-an-email" }, { startDate: "2026-02-30" }, { startDate: "05/01/2026" },
    { basicSalaryMinor: -1 }, { basicSalaryMinor: 10.5 }, { basicSalaryMinor: 1e20 }, { companyId: "other" },
  ])("refuses %j", (change) => {
    expect(newEmployeeSchema.safeParse({ ...employee, ...change }).success).toBe(false);
  });

  it("only allows the email and status to change", () => {
    expect(employeeChangesSchema.safeParse({ status: "inactive" }).success).toBe(true);
    expect(employeeChangesSchema.safeParse({}).success).toBe(false);
    expect(employeeChangesSchema.safeParse({ basicSalaryMinor: 5 }).success).toBe(false);
  });

  it("requires pay items above zero, in whole minor units", () => {
    const item = { name: "Transport", kind: "earning", taxable: true, amountMinor: 1 };
    expect(newPayItemSchema.parse(item).reducesTaxable).toBe(false);
    expect(newPayItemSchema.safeParse({ ...item, amountMinor: 0 }).success).toBe(false);
    expect(newPayItemSchema.safeParse({ ...item, amountMinor: 0.5 }).success).toBe(false);
  });
});

describe("termsOn", () => {
  const terms = [{ validFrom: "2026-07-01", pay: 2 }, { validFrom: "2026-01-01", pay: 1 }];
  it("picks the terms in force on the day", () => {
    expect(termsOn(terms, "2026-06-30")?.pay).toBe(1);
    expect(termsOn(terms, "2026-07-01")?.pay).toBe(2);
  });
  it("lets a later entry correct one for the same day", () => {
    const at = (validFrom: string, pay: number, minute: number) =>
      ({ validFrom, pay, createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)) });
    const corrected = [at("2026-07-01", 9, 3), at("2026-07-01", 2, 1), at("2026-01-01", 1, 0)];
    expect(termsOn(corrected, "2026-07-15")?.pay).toBe(9);
    expect(termsHistory(corrected).map((entry) => entry.pay)).toEqual([9, 1]);
  });
  it("falls back to the earliest terms", () => {
    expect(termsOn(terms, "2025-01-01")?.pay).toBe(1);
    expect(termsOn([], "2025-01-01")).toBeUndefined();
  });
});
