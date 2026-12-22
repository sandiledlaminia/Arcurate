// Which countries Arcurate can calculate payroll for.
//
// Phase 3 turns this into full country packs with effective dates and sources.
// For now it only says that Eswatini exists, and that nobody has verified it.

import type { CountryCode } from "./countries";

export type PayrollPack = { id: string; status: "draft" | "verified" };

const PACKS: Partial<Record<CountryCode, PayrollPack>> = {
  SZ: { id: "SZ-draft", status: "draft" },
};

export function findPayrollPack(countryCode: string | null): PayrollPack | null {
  return PACKS[countryCode as CountryCode] ?? null;
}
