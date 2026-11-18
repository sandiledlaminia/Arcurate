import type { PayeTable, ContributionRule } from "./types";

// EXAMPLE NUMBERS ONLY. These are NOT real Eswatini rates.
// Replace them with the real figures from ERS and ENPF before using real pay.
export const RATES_LABEL = "EXAMPLE-RATES-NOT-FOR-REAL-PAY";

export const periodsPerYear = 12; // monthly pay

export const payeTable: PayeTable = {
  brackets: [
    { upTo: 10_000_000, rate: 0.1 },
    { upTo: 20_000_000, rate: 0.2 },
    { upTo: null, rate: 0.3 },
  ],
  annualRebateCents: 0,
};

export const employeeContribution: ContributionRule = {
  rate: 0.05,
  monthlyCeilingCents: 200_000,
};

export const employerContribution: ContributionRule = {
  rate: 0.05,
  monthlyCeilingCents: 200_000,
};

export const contributionReducesTaxable = false;

// Is the provident fund worked out on basic salary only, or on all earnings?
// EXAMPLE choice. Confirm the real rule with ENPF.
export const contributionBase: "basic" | "gross" = "basic";