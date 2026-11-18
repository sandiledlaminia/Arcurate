import {
  contributionBase,
  contributionReducesTaxable,
  employeeContribution,
  employerContribution,
  payeTable,
} from "./exampleRates";
import type { ContributionRule, PayeTable } from "./types";

export type PayrollSettings = {
  paye: PayeTable;
  employeeContribution: ContributionRule;
  employerContribution: ContributionRule;
  contributionReducesTaxable: boolean;
  contributionBase: "basic" | "gross";
};

export type PayrollSettingsDocument = {
  schemaVersion: 1;
  firstBracketUpToCents: number;
  secondBracketUpToCents: number;
  firstBracketRate: number;
  secondBracketRate: number;
  topBracketRate: number;
  annualRebateCents: number;
  employeeContributionRate: number;
  employeeContributionCeilingCents: number | null;
  employerContributionRate: number;
  employerContributionCeilingCents: number | null;
  contributionBase: "basic" | "gross";
  contributionReducesTaxable: boolean;
};

const MAX_CENTS = 100_000_000_000;

export function createDefaultPayrollSettings(): PayrollSettings {
  return {
    paye: {
      brackets: payeTable.brackets.map((bracket) => ({ ...bracket })),
      annualRebateCents: payeTable.annualRebateCents,
    },
    employeeContribution: { ...employeeContribution },
    employerContribution: { ...employerContribution },
    contributionReducesTaxable,
    contributionBase,
  };
}

export function validatePayrollSettings(settings: PayrollSettings) {
  const [first, second, top] = settings.paye.brackets;
  if (
    settings.paye.brackets.length !== 3 ||
    !first ||
    !second ||
    !top ||
    first.upTo === null ||
    second.upTo === null ||
    top.upTo !== null
  ) {
    return "Use two bounded tax bands followed by one unlimited top band.";
  }
  if (
    !Number.isSafeInteger(first.upTo) ||
    !Number.isSafeInteger(second.upTo) ||
    first.upTo <= 0 ||
    second.upTo <= first.upTo ||
    second.upTo > MAX_CENTS
  ) {
    return "Tax band limits must be positive, increasing whole-cent amounts.";
  }
  if (
    !Number.isSafeInteger(settings.paye.annualRebateCents) ||
    settings.paye.annualRebateCents < 0 ||
    settings.paye.annualRebateCents > MAX_CENTS
  ) {
    return "The annual rebate must be a non-negative whole-cent amount.";
  }
  const rates = [
    first.rate,
    second.rate,
    top.rate,
    settings.employeeContribution.rate,
    settings.employerContribution.rate,
  ];
  if (rates.some((rate) => !Number.isFinite(rate) || rate < 0 || rate > 1)) {
    return "Rates must be between 0% and 100%.";
  }
  const ceilings = [
    settings.employeeContribution.monthlyCeilingCents,
    settings.employerContribution.monthlyCeilingCents,
  ];
  if (
    ceilings.some(
      (ceiling) =>
        ceiling !== null &&
        (!Number.isSafeInteger(ceiling) || ceiling < 0 || ceiling > MAX_CENTS)
    )
  ) {
    return "Contribution ceilings must be blank or non-negative whole-cent amounts.";
  }
  if (
    settings.contributionBase !== "basic" &&
    settings.contributionBase !== "gross"
  ) {
    return "Choose basic salary or gross pay as the contribution base.";
  }
  if (typeof settings.contributionReducesTaxable !== "boolean") {
    return "Choose whether the employee contribution reduces taxable pay.";
  }
  return null;
}

export function serializePayrollSettings(
  settings: PayrollSettings
): PayrollSettingsDocument {
  const error = validatePayrollSettings(settings);
  if (error) throw new Error(error);

  const [first, second, top] = settings.paye.brackets;
  if (!first || !second || !top || first.upTo === null || second.upTo === null) {
    throw new Error("The tax table must contain exactly three valid bands.");
  }

  return {
    schemaVersion: 1,
    firstBracketUpToCents: first.upTo,
    secondBracketUpToCents: second.upTo,
    firstBracketRate: first.rate,
    secondBracketRate: second.rate,
    topBracketRate: top.rate,
    annualRebateCents: settings.paye.annualRebateCents,
    employeeContributionRate: settings.employeeContribution.rate,
    employeeContributionCeilingCents:
      settings.employeeContribution.monthlyCeilingCents,
    employerContributionRate: settings.employerContribution.rate,
    employerContributionCeilingCents:
      settings.employerContribution.monthlyCeilingCents,
    contributionBase: settings.contributionBase,
    contributionReducesTaxable: settings.contributionReducesTaxable,
  };
}

export function parsePayrollSettings(
  data: Record<string, unknown> | null
): PayrollSettings {
  if (data === null) return createDefaultPayrollSettings();
  const savedData = data;

  function numberField(key: string) {
    const value = savedData[key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Saved payroll settings contain an invalid ${key}.`);
    }
    return value;
  }

  function centsField(key: string) {
    const value = numberField(key);
    if (!Number.isSafeInteger(value)) {
      throw new Error(`Saved payroll settings contain an invalid ${key}.`);
    }
    return value;
  }

  function ceilingField(key: string) {
    const value = savedData[key];
    if (value === null) return null;
    if (typeof value !== "number" || !Number.isSafeInteger(value)) {
      throw new Error(`Saved payroll settings contain an invalid ${key}.`);
    }
    return value;
  }

  if (savedData.schemaVersion !== 1) {
    throw new Error("These payroll settings use an unsupported format.");
  }
  if (
    savedData.contributionBase !== "basic" &&
    savedData.contributionBase !== "gross"
  ) {
    throw new Error("Saved payroll settings contain an invalid contribution base.");
  }
  if (typeof savedData.contributionReducesTaxable !== "boolean") {
    throw new Error(
      "Saved payroll settings contain an invalid taxable-pay policy."
    );
  }

  const settings: PayrollSettings = {
    paye: {
      brackets: [
        {
          upTo: centsField("firstBracketUpToCents"),
          rate: numberField("firstBracketRate"),
        },
        {
          upTo: centsField("secondBracketUpToCents"),
          rate: numberField("secondBracketRate"),
        },
        { upTo: null, rate: numberField("topBracketRate") },
      ],
      annualRebateCents: centsField("annualRebateCents"),
    },
    employeeContribution: {
      rate: numberField("employeeContributionRate"),
      monthlyCeilingCents: ceilingField("employeeContributionCeilingCents"),
    },
    employerContribution: {
      rate: numberField("employerContributionRate"),
      monthlyCeilingCents: ceilingField("employerContributionCeilingCents"),
    },
    contributionBase: savedData.contributionBase,
    contributionReducesTaxable: savedData.contributionReducesTaxable,
  };

  const error = validatePayrollSettings(settings);
  if (error) throw new Error(`Saved payroll settings are invalid: ${error}`);
  return settings;
}
