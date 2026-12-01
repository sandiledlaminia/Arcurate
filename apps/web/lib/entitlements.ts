export const FEATURES = ["attendance", "timesheets", "leave", "payroll", "calendar", "mobileApp", "notifications", "customBranding", "apiAccess"] as const;
export type Feature = (typeof FEATURES)[number];
export type TenantEntitlementData = { plan?: unknown; status?: unknown; featureOverrides?: unknown };
export type PlanEntitlementData = { features?: unknown };
export type Entitlements = { features: Set<string>; suspended: boolean };

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function effectiveEntitlements(tenant: TenantEntitlementData, plan?: PlanEntitlementData): Entitlements {
  const suspended = tenant.status === "suspended";
  if (typeof tenant.plan !== "string" || !tenant.plan || typeof tenant.status !== "string" || !tenant.status) {
    return { features: new Set(FEATURES), suspended };
  }
  const features = new Set(strings(plan?.features));
  const overrides = tenant.featureOverrides;
  if (overrides && typeof overrides === "object") {
    const data = overrides as { grant?: unknown; revoke?: unknown };
    strings(data.grant).forEach((feature) => features.add(feature));
    strings(data.revoke).forEach((feature) => features.delete(feature));
  }
  return { features, suspended };
}

export function routeEnabled(pathname: string, features: Set<string>): boolean {
  const section = pathname.split("/")[2];
  if (pathname.startsWith("/portal/attendance")) return features.has("attendance") || features.has("timesheets");
  const feature: Record<string, Feature> = { attendance: "attendance", timesheets: "timesheets", leave: "leave", payroll: "payroll", payslips: "payroll", calendar: "calendar", notifications: "notifications" };
  return !feature[section] || features.has(feature[section]);
}
