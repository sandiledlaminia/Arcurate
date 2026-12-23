// Which countries Arcurate can calculate payroll for. To add one, write its
// file next to eswatini.ts and list it here.

import type { PayrollPack } from "../payroll/pack";
import type { CountryCode } from "./countries";
import { ESWATINI } from "./eswatini";

const PACKS: Partial<Record<CountryCode, PayrollPack>> = {
  SZ: ESWATINI,
};

export function findPayrollPack(countryCode: string | null | undefined): PayrollPack | null {
  return PACKS[countryCode as CountryCode] ?? null;
}
