// The payroll settings form holds typed text, such as "33" for 33%.
// These functions turn saved rates into that text, and back again when saving.
import { validatePayrollSettings, type PayrollSettings } from "@/domain/payroll/settings";

export type PayrollDraft = {
  asOf: string;
  firstBracketLimit: string;
  firstBracketRate: string;
  secondBracketLimit: string;
  secondBracketRate: string;
  thirdBracketLimit: string;
  thirdBracketRate: string;
  topBracketRate: string;
  annualRebate: string;
  employeeContributionRate: string;
  employeeContributionCeiling: string;
  employerContributionRate: string;
  employerContributionCeiling: string;
  contributionBase: "basic" | "gross";
  contributionReducesTaxable: boolean;
};

export function settingsToDraft(settings: PayrollSettings, asOf: string): PayrollDraft {
  const [first, second, third, top] = settings.paye.brackets;
  if (!first || !second || !third || !top || first.upTo === null || second.upTo === null || third.upTo === null) {
    throw new Error("The saved tax table does not have the expected four bands.");
  }
  const money = (cents: number | null) =>
    cents === null ? "" : (cents / 100).toFixed(2);
  // 0.07 * 100 is 7.000000000000001 in JavaScript, so round the leftovers away.
  const rate = (value: number) => String(Number((value * 100).toFixed(6)));

  return {
    asOf,
    firstBracketLimit: money(first.upTo),
    firstBracketRate: rate(first.rate),
    secondBracketLimit: money(second.upTo),
    secondBracketRate: rate(second.rate),
    thirdBracketLimit: money(third.upTo),
    thirdBracketRate: rate(third.rate),
    topBracketRate: rate(top.rate),
    annualRebate: money(settings.paye.annualRebateCents),
    employeeContributionRate: rate(settings.employeeContribution.rate),
    employeeContributionCeiling: money(
      settings.employeeContribution.monthlyCeilingCents
    ),
    employerContributionRate: rate(settings.employerContribution.rate),
    employerContributionCeiling: money(
      settings.employerContribution.monthlyCeilingCents
    ),
    contributionBase: settings.contributionBase,
    contributionReducesTaxable: settings.contributionReducesTaxable,
  };
}

function parseMoney(value: string, label: string, allowBlank = false) {
  if (allowBlank && value.trim() === "") return null;
  const amount = Number(value);
  if (!value.trim() || !Number.isFinite(amount) || amount < 0) {
    throw new Error(`${label} must be a non-negative amount.`);
  }
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents)) {
    throw new Error(`${label} is too large.`);
  }
  return cents;
}

function parsePercent(value: string, label: string) {
  const percent = Number(value);
  if (!value.trim() || !Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error(`${label} must be between 0% and 100%.`);
  }
  return percent / 100;
}

export function draftToSettings(draft: PayrollDraft): PayrollSettings {
  const firstLimit = parseMoney(draft.firstBracketLimit, "First tax band limit");
  const secondLimit = parseMoney(draft.secondBracketLimit, "Second tax band limit");
  const thirdLimit = parseMoney(draft.thirdBracketLimit, "Third tax band limit");
  const annualRebate = parseMoney(draft.annualRebate, "Annual rebate");

  if (firstLimit === null || secondLimit === null || thirdLimit === null || annualRebate === null) {
    throw new Error("Enter values for all three tax band limits and the annual rebate.");
  }

  const settings: PayrollSettings = {
    paye: {
      brackets: [
        {
          upTo: firstLimit,
          rate: parsePercent(draft.firstBracketRate, "First tax rate"),
        },
        {
          upTo: secondLimit,
          rate: parsePercent(draft.secondBracketRate, "Second tax rate"),
        },
        {
          upTo: thirdLimit,
          rate: parsePercent(draft.thirdBracketRate, "Third tax rate"),
        },
        {
          upTo: null,
          rate: parsePercent(draft.topBracketRate, "Top tax rate"),
        },
      ],
      annualRebateCents: annualRebate,
    },
    employeeContribution: {
      rate: parsePercent(
        draft.employeeContributionRate,
        "Employee contribution rate"
      ),
      monthlyCeilingCents: parseMoney(
        draft.employeeContributionCeiling,
        "Employee contribution ceiling",
        true
      ),
    },
    employerContribution: {
      rate: parsePercent(
        draft.employerContributionRate,
        "Employer contribution rate"
      ),
      monthlyCeilingCents: parseMoney(
        draft.employerContributionCeiling,
        "Employer contribution ceiling",
        true
      ),
    },
    contributionBase: draft.contributionBase,
    contributionReducesTaxable: draft.contributionReducesTaxable,
  };

  const error = validatePayrollSettings(settings);
  if (error) throw new Error(error);
  return settings;
}
