import { useEffect } from "react";
import type { Appearance } from "@/domain/companies/settings";
import { useApiQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/api";

// Applies the company's color and corners to the whole page. Returns an error
// message if they could not be loaded.
export function useCompanyAppearance(enabled: boolean): string {
  const { data, error } = useApiQuery<Appearance>(enabled ? "/settings/appearance" : null);
  const color = enabled ? data?.color : undefined;
  const corners = enabled ? data?.corners : undefined;

  useEffect(() => {
    const root = document.documentElement;
    if (!color || !corners) return;
    root.dataset.companyColor = color;
    root.dataset.companyCorners = corners;
    return () => {
      root.removeAttribute("data-company-color");
      root.removeAttribute("data-company-corners");
    };
  }, [color, corners]);

  return enabled && !data && error ? errorMessage(error, "Could not read company appearance.") : "";
}
