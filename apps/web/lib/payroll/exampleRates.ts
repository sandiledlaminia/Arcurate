import type { PayeTable, ContributionRule } from "./types";

// Estimates only: confirm rates and individual circumstances before real pay.
export const RATES_LABEL = "ESTIMATE-PAYROLL";

export const periodsPerYear = 12; // monthly pay

export const payeTable: PayeTable = {
  brackets: [
    { upTo: 10_000_000, rate: 0.2 },
    { upTo: 15_000_000, rate: 0.25 },
    { upTo: 20_000_000, rate: 0.3 },
    { upTo: null, rate: 0.33 },
  ],
  annualRebateCents: 820_000,
};

export const employeeContribution: ContributionRule = {
  rate: 0.05,
  monthlyCeilingCents: 430_000,
};

export const employerContribution: ContributionRule = {
  rate: 0.05,
  monthlyCeilingCents: 430_000,
};

export const contributionReducesTaxable = true;

// The wage base depends on the employee's circumstances; confirm with ENPF.
export const contributionBase: "basic" | "gross" = "basic";