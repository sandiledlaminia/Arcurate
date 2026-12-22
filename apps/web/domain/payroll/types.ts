// All money is in cents (whole numbers). Rates are decimals: 10% = 0.10.

// One band of the tax table.
// upTo = top of this band in annual income (cents). null = no limit (top band).
export type Bracket = {
  upTo: number | null;
  rate: number;
};

export type PayeTable = {
  brackets: Bracket[];
  annualRebateCents: number; // amount subtracted from the yearly tax
};

export type ContributionRule = {
  rate: number;
  monthlyCeilingCents: number | null; // max pay the rate applies to. null = no cap
};

// One allowance or deduction on an employee (recurring every month).
export type PayItemLine = {
  name: string;
  kind: "earning" | "deduction";
  taxable: boolean; // only matters for earnings
  reducesTaxable?: boolean; // only for allowable deductions
  amountCents: number; // always positive: "kind" says whether it adds or subtracts
};

export type PayslipInput = {
  basicCents: number; // basic salary for the period
  items: PayItemLine[]; // allowances and deductions
  periodsPerYear: number; // 12 for monthly pay
  paye: PayeTable;
  employeeContribution: ContributionRule;
  employerContribution: ContributionRule;
  // Does the employee's contribution reduce the income that gets taxed?
  // The ERS guide and online calculator differ on this treatment.
  contributionReducesTaxable: boolean;
  // Is the provident fund worked out on basic salary only, or on all earnings?
  // A rule to confirm with ENPF.
  contributionBase: "basic" | "gross";
};

export type Payslip = {
  basicCents: number;
  extraTaxableEarningsCents: number; // taxable allowances added to basic
  extraNonTaxableEarningsCents: number; // non-taxable allowances added to basic
  grossCents: number; // basic + all earnings
  taxableCents: number;
  payeCents: number;
  employeeContributionCents: number;
  employerContributionCents: number;
  otherDeductionsCents: number; // the "deduction" items, taken after tax
  netCents: number;
  employerCostCents: number;
  lines: PayItemLine[]; // copy of the items, so the payslip is a full snapshot
};