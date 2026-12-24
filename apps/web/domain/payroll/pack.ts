// What a country must supply before Arcurate can calculate its payroll, and
// how the rates for a given month are chosen. No country is named here.

import type { PayrollSettings } from "./settings";
import type { ContributionRule, PayeTable } from "./types";

// A rate, the days it applies to, and where it came from.
export type DatedRate<T> = {
  validFrom: string; // YYYY-MM-DD
  validTo: string | null; // null means no end date has been announced
  source: string;
  value: T;
};

export type PayrollPack = {
  id: string;
  countryCode: string;
  // "verified" means a payroll practitioner has checked it. Live payroll needs that.
  status: "draft" | "verified";
  periodsPerYear: number;
  paye: DatedRate<PayeTable>[];
  contributions: DatedRate<{ employee: ContributionRule; employer: ContributionRule }>[];
  contributionBase: "basic" | "gross";
  contributionReducesTaxable: boolean;
  // Wording that only makes sense in this country.
  text: {
    fundName: string;
    payrollWarning: string;
    settingsWarning: string;
    ceilingHint: string;
    reducesTaxableHint: string;
    allowableDeductionHint: string;
    currencyName: string;
  };
  links: { label: string; url: string }[];
};

// The label saved on every payslip. It can never change afterwards, so a
// payslip made for teaching always says so.
export function ratesLabel(pack: PayrollPack, isTraining: boolean): string {
  const label = pack.status === "verified" ? pack.id : "ESTIMATE-PAYROLL";
  return isTraining ? `TRAINING-${label}` : label;
}

// The warning a payslip must show, or null for a real one.
export function payslipWarning(label: string): string | null {
  if (label.includes("TRAINING")) return "TRAINING ONLY. Made-up data. This is not a real payslip.";
  if (label.includes("EXAMPLE")) return "EXAMPLE RATES. This payslip is for testing only and is not a valid payslip.";
  if (label.includes("ESTIMATE")) return "PAYROLL ESTIMATE. Verify the assumptions and eligibility before real pay.";
  return null;
}

export function lastDayOf(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return `${period}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`;
}

function pick<T>(rates: DatedRate<T>[], day: string): { value: T; known: boolean } {
  const match = rates.find((rate) => rate.validFrom <= day && (rate.validTo === null || day <= rate.validTo));
  if (match) return { value: match.value, known: true };
  // Nothing official for this day. Use the nearest, so a preview still works.
  const ordered = [...rates].sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  const nearest = ordered.filter((rate) => rate.validFrom <= day).at(-1) ?? ordered[0];
  return { value: nearest.value, known: false };
}

// The official rates on a day. "missing" names any with no official value.
export function officialRates(pack: PayrollPack, day: string): { settings: PayrollSettings; missing: string[] } {
  const paye = pick(pack.paye, day);
  const contributions = pick(pack.contributions, day);
  return {
    settings: {
      paye: structuredClone(paye.value),
      employeeContribution: { ...contributions.value.employee },
      employerContribution: { ...contributions.value.employer },
      contributionBase: pack.contributionBase,
      contributionReducesTaxable: pack.contributionReducesTaxable,
    },
    missing: [...(paye.known ? [] : ["PAYE"]), ...(contributions.known ? [] : [pack.text.fundName])],
  };
}

// What a company saved, and the day whose rates its form was showing.
export type SavedRates = { asOf: string; settings: PayrollSettings };

const sameNumber = (a: number | null, b: number | null) =>
  a === b || (a !== null && b !== null && Math.abs(a - b) < 1e-9);

function sameTable(a: PayeTable, b: PayeTable) {
  return a.annualRebateCents === b.annualRebateCents
    && a.brackets.length === b.brackets.length
    && a.brackets.every((band, i) => band.upTo === b.brackets[i].upTo && sameNumber(band.rate, b.brackets[i].rate));
}

// The rates a company uses on a day. Only the values it really changed are
// kept. Everything else follows the official rates, so a company that only
// changed one tax rate still gets the new fund ceiling each January.
export function companyRates(pack: PayrollPack, saved: SavedRates | null, day: string) {
  const { settings, missing } = officialRates(pack, day);
  const changed: string[] = [];
  if (!saved) return { settings, missing, changed };

  const before = officialRates(pack, saved.asOf).settings;
  const own = saved.settings;
  const { fundName } = pack.text;

  if (!sameTable(own.paye, before.paye)) {
    settings.paye = own.paye;
    changed.push("PAYE bands and rebate");
  }
  for (const side of ["employee", "employer"] as const) {
    const key = `${side}Contribution` as const;
    if (!sameNumber(own[key].rate, before[key].rate)) {
      settings[key].rate = own[key].rate;
      changed.push(`${side} ${fundName} rate`);
    }
    if (!sameNumber(own[key].monthlyCeilingCents, before[key].monthlyCeilingCents)) {
      settings[key].monthlyCeilingCents = own[key].monthlyCeilingCents;
      changed.push(`${side} ${fundName} ceiling`);
    }
  }
  if (own.contributionBase !== before.contributionBase) {
    settings.contributionBase = own.contributionBase;
    changed.push("pay the contribution is based on");
  }
  if (own.contributionReducesTaxable !== before.contributionReducesTaxable) {
    settings.contributionReducesTaxable = own.contributionReducesTaxable;
    changed.push(`whether ${fundName} reduces taxable pay`);
  }
  return { settings, missing, changed };
}
