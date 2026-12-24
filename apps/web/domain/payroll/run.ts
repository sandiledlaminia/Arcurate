// Works out a whole month of payroll, and decides whether it may be finalised.

import { calculatePayslip } from "./engine";
import type { PayrollSettings } from "./settings";
import type { PayItemLine, Payslip } from "./types";

export type PayablePerson = { basicCents: number; items: PayItemLine[] };

export type RunTotals = {
  grossMinor: number;
  payeMinor: number;
  employeeContributionMinor: number;
  netMinor: number;
  employerCostMinor: number;
};

export function calculateRun<T extends PayablePerson>(
  people: T[],
  settings: PayrollSettings,
  periodsPerYear: number
): { rows: { person: T; slip: Payslip }[]; totals: RunTotals } {
  const rows = people.map((person) => ({
    person,
    slip: calculatePayslip({ basicCents: person.basicCents, items: person.items, periodsPerYear, ...settings }),
  }));
  const sum = (pick: (slip: Payslip) => number) => rows.reduce((total, { slip }) => total + pick(slip), 0);
  return {
    rows,
    totals: {
      grossMinor: sum((slip) => slip.grossCents),
      payeMinor: sum((slip) => slip.payeCents),
      employeeContributionMinor: sum((slip) => slip.employeeContributionCents),
      netMinor: sum((slip) => slip.netCents),
      employerCostMinor: sum((slip) => slip.employerCostCents),
    },
  };
}

// The reason this run may not be finalised, or null if it may.
export function findFinaliseProblem(run: {
  period: string;
  currentPeriod: string; // this month, in the company's time zone
  isLive: boolean;
  isTraining: boolean;
  packStatus: "draft" | "verified";
  missingRates: string[];
  rows: { fullName: string; netMinor: number }[];
}): string | null {
  if (run.period > run.currentPeriod) {
    return "This month has not started yet, so it can only be previewed.";
  }
  if (run.rows.length === 0) return "No active employees. Add some on the employees page first.";
  if (run.missingRates.length > 0) {
    return `There is no official ${run.missingRates.join(" or ")} rate for ${run.period}, so this month can only be previewed.`;
  }
  const negative = run.rows.filter((row) => row.netMinor < 0).map((row) => row.fullName);
  if (negative.length > 0) {
    return `Deductions are higher than pay for ${negative.join(", ")}. Correct their pay items first.`;
  }
  if (run.isLive && !run.isTraining && run.packStatus !== "verified") {
    return "A payroll practitioner must verify this country's rates before real payroll can be finalized.";
  }
  return null;
}

// The preview, as the API returns it.
export type PayrollPreview = {
  period: string;
  currency: string;
  finalized: boolean;
  // Changes whenever any figure does. Finalising sends it back.
  fingerprint: string;
  problem: string | null;
  missingRates: string[];
  changedRates: string[]; // values the company set itself
  partMonth: string[]; // people who started or left during the month
  rows: ({ employeeId: string; fullName: string } & RunTotals)[];
  totals: RunTotals;
};

// One finished month in the list of past payrolls.
export type PastRun = Pick<RunTotals, "grossMinor" | "netMinor" | "employerCostMinor"> & {
  period: string;
  currency: string;
  employeeCount: number;
};

// A saved payslip, as the API returns it. It never changes.
export type SavedPayslip = {
  id: string;
  employeeId: string;
  period: string;
  currency: string;
  fullName: string;
  jobTitle: string;
  idNumber: string | null;
  startDate: string | null;
  dateOfBirth: string | null;
  taxNumber: string | null;
  paypoint: string | null;
  grade: string | null;
  costCentre: string | null;
  basicMinor: number;
  grossMinor: number;
  taxableMinor: number;
  payeMinor: number;
  employeeContributionMinor: number;
  employerContributionMinor: number;
  otherDeductionsMinor: number;
  netMinor: number;
  employerCostMinor: number;
  lines: { name: string; kind: "earning" | "deduction"; taxable: boolean; amountMinor: number }[];
  ratesLabel: string;
};
