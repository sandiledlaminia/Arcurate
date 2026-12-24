import { describe, expect, it } from "vitest";
import { hasLeft, isPaidFor, isPartMonth, type Employment } from "./employment";

const person = (change: Partial<Employment> = {}): Employment =>
  ({ startDate: "2026-01-05", leavingDate: null, status: "active", ...change });
const november = ["2026-11-01", "2026-11-30"] as const;

describe("employment", () => {
  it("pays people for the months they worked in", () => {
    expect(isPaidFor(person(), ...november)).toBe(true);
    expect(isPaidFor(person({ startDate: "2026-12-01" }), ...november)).toBe(false);
    expect(isPaidFor(person({ startDate: "2026-11-30" }), ...november)).toBe(true);
    expect(isPaidFor(person({ status: "inactive" }), ...november)).toBe(false);
  });

  it("gives leavers a last payslip, even after they are deactivated", () => {
    const left = (leavingDate: string) => person({ leavingDate, status: "inactive" });
    expect(isPaidFor(left("2026-11-01"), ...november)).toBe(true);
    expect(isPaidFor(left("2026-12-15"), ...november)).toBe(true);
    expect(isPaidFor(left("2026-10-31"), ...november)).toBe(false);
  });

  it("notices who worked only part of the month", () => {
    expect(isPartMonth(person(), ...november)).toBe(false);
    expect(isPartMonth(person({ startDate: "2026-11-02" }), ...november)).toBe(true);
    expect(isPartMonth(person({ leavingDate: "2026-11-29" }), ...november)).toBe(true);
    expect(isPartMonth(person({ leavingDate: "2026-11-30" }), ...november)).toBe(false);
  });

  it("ends access after the last working day, or at once when deactivated", () => {
    expect(hasLeft(person({ leavingDate: "2026-11-10" }), "2026-11-10")).toBe(false);
    expect(hasLeft(person({ leavingDate: "2026-11-10" }), "2026-11-11")).toBe(true);
    expect(hasLeft(person({ status: "inactive" }), "2026-11-10")).toBe(true);
  });
});
