"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { effectiveEntitlements, type Entitlements, type TenantEntitlementData } from "@/lib/entitlements";

type State = { tenantId: string; value: Entitlements | null; error: string };
export const EntitlementsContext = createContext<Entitlements | null>(null);
export function useEntitlements() {
  const value = useContext(EntitlementsContext);
  if (!value) throw new Error("Entitlements are unavailable.");
  return value;
}

export function useTenantEntitlements(tenantId: string | null) {
  const [state, setState] = useState<State | null>(null);
  useEffect(() => {
    if (!tenantId) return;
    let stopPlan: (() => void) | undefined;
    const fail = (error: Error) => setState({ tenantId, value: null, error: error.message });
    const stopTenant = onSnapshot(doc(db, "tenants", tenantId), (snapshot) => {
      stopPlan?.();
      stopPlan = undefined;
      if (!snapshot.exists()) { fail(new Error("Company profile not found.")); return; }
      const tenant = snapshot.data() as TenantEntitlementData;
      if (typeof tenant.plan !== "string" || !tenant.plan || typeof tenant.status !== "string" || !tenant.status || tenant.status === "suspended") {
        setState({ tenantId, value: effectiveEntitlements(tenant), error: "" });
        return;
      }
      setState({ tenantId, value: null, error: "" });
      stopPlan = onSnapshot(doc(db, "plans", tenant.plan), (plan) => {
        if (!plan.exists()) { fail(new Error("Company plan not found. Contact support.")); return; }
        setState({ tenantId, value: effectiveEntitlements(tenant, plan.data()), error: "" });
      }, fail);
    }, fail);
    return () => { stopTenant(); stopPlan?.(); };
  }, [tenantId]);
  return state?.tenantId === tenantId ? state : null;
}
