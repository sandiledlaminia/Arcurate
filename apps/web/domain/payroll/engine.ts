import type {
  PayeTable,
  Bracket,
  ContributionRule,
  PayslipInput,
  Payslip,
} from "./types";

// Tax on a yearly amount, using graduated bands.
// Each slice of income is taxed at its own band's rate.
export function calculateAnnualTax(annualTaxableCents: number, brackets: Bracket[]): number {
  let tax = 0;
  let lower = 0; // where the current band starts

  for (const band of brackets) {
    const upper = band.upTo ?? Infinity;
    if (annualTaxableCents > lower) {
      // The part of income that falls inside this band
      const slice = Math.min(annualTaxableCents, upper) - lower;
      tax += slice * band.rate;
    }
    lower = upper;
  }
  return Math.round(tax);
}

// Monthly PAYE: work out the yearly tax, subtract the rebate, split across periods.
export function calculatePaye(
  taxablePerPeriodCents: number,
  periodsPerYear: number,
  table: PayeTable
): number {
  const annualTaxable = taxablePerPeriodCents * periodsPerYear;
  const annualTax = calculateAnnualTax(annualTaxable, table.brackets);
  const afterRebate = Math.max(0, annualTax - table.annualRebateCents);
  return Math.round(afterRebate / periodsPerYear);
}

// A contribution: a rate applied to pay, optionally capped at a ceiling.
export function calculateContribution(grossCents: number, rule: ContributionRule): number {
  const base =
    rule.monthlyCeilingCents === null
      ? grossCents
      : Math.min(grossCents, rule.monthlyCeilingCents);
  return Math.round(base * rule.rate);
}

// Gross to net: puts the pieces together.
export function calculatePayslip(input: PayslipInput): Payslip {
  // 1. Sort the pay items into three piles and add each pile up.
  let extraTaxableEarningsCents = 0;
  let extraNonTaxableEarningsCents = 0;
  let otherDeductionsCents = 0;
  let allowableDeductionsCents = 0;

  for (const item of input.items) {
    if (item.kind === "deduction") {
      otherDeductionsCents += item.amountCents;
      if (item.reducesTaxable) allowableDeductionsCents += item.amountCents;
    } else if (item.taxable) {
      extraTaxableEarningsCents += item.amountCents;
    } else {
      extraNonTaxableEarningsCents += item.amountCents;
    }
  }

  // 2. Gross pay is everything the employee earns.
  const grossCents =
    input.basicCents + extraTaxableEarningsCents + extraNonTaxableEarningsCents;

  // 3. Provident fund: on basic only, or on gross, depending on the setting.
  const contributionBaseCents =
    input.contributionBase === "basic" ? input.basicCents : grossCents;

  const employeeContributionCents = calculateContribution(
    contributionBaseCents,
    input.employeeContribution
  );
  const employerContributionCents = calculateContribution(
    contributionBaseCents,
    input.employerContribution
  );

  // 4. Taxable pay: basic + taxable allowances (non-taxable ones are left out).
  const taxableCents = Math.max(
    0,
    input.basicCents + extraTaxableEarningsCents - allowableDeductionsCents -
      (input.contributionReducesTaxable ? employeeContributionCents : 0)
  );

  // 5. Tax, then net pay. Deductions come off after tax.
  const payeCents = calculatePaye(taxableCents, input.periodsPerYear, input.paye);

  return {
    basicCents: input.basicCents,
    extraTaxableEarningsCents,
    extraNonTaxableEarningsCents,
    grossCents,
    taxableCents,
    payeCents,
    employeeContributionCents,
    employerContributionCents,
    otherDeductionsCents,
    netCents: grossCents - payeCents - employeeContributionCents - otherDeductionsCents,
    employerCostCents: grossCents + employerContributionCents,
    lines: input.items,
  };
}