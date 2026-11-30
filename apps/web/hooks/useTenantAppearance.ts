"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseAppearance } from "@/lib/appearance";

export function useTenantAppearance(tenantId: string | null) {
  const [error, setError] = useState("");

  useEffect(() => {
    const root = document.documentElement;
    root.removeAttribute("data-company-color");
    root.removeAttribute("data-company-corners");
    if (!tenantId) return;

    const unsubscribe = onSnapshot(doc(db, "tenants", tenantId, "settings", "appearance"), (snapshot) => {
      try {
        const appearance = parseAppearance(snapshot.exists() ? snapshot.data() : null);
        root.dataset.companyColor = appearance.color;
        root.dataset.companyCorners = appearance.corners;
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not read company appearance.");
      }
    }, (err) => setError(err.message));

    return () => {
      unsubscribe();
      root.removeAttribute("data-company-color");
      root.removeAttribute("data-company-corners");
    };
  }, [tenantId]);

  return error;
}
