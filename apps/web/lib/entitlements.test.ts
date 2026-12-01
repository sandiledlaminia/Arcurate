import { describe, expect, it } from "vitest";
import { effectiveEntitlements, FEATURES, routeEnabled } from "./entitlements";

describe("company entitlements", () => {
  it("keeps legacy companies enabled while honoring suspension", () => {
    expect([...effectiveEntitlements({}).features]).toEqual([...FEATURES]);
    expect(effectiveEntitlements({ status: "suspended" }).suspended).toBe(true);
    expect(effectiveEntitlements({ plan: "starter" }).features.has("payroll")).toBe(true);
  });
  it("applies grants before revocations", () => {
    const result = effectiveEntitlements({ plan: "starter", status: "active", featureOverrides: { grant: ["payroll", "leave"], revoke: ["leave"] } }, { features: ["leave", "attendance"] });
    expect([...result.features].sort()).toEqual(["attendance", "payroll"]);
    expect(result.suspended).toBe(false);
  });
  it("handles missing plans conservatively and gates shared attendance routes", () => {
    expect(effectiveEntitlements({ plan: "missing", status: "active" }).features.size).toBe(0);
    expect(routeEnabled("/portal/attendance", new Set(["timesheets"]))).toBe(true);
    expect(routeEnabled("/dashboard/attendance", new Set(["timesheets"]))).toBe(false);
    expect(routeEnabled("/dashboard/payroll/2026-01", new Set())).toBe(false);
  });
});
