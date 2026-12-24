// Calculates payroll from the database and saves finished runs. The browser
// never sends a figure, only which month to run.

import { createHash } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { localDay } from "../../domain/attendance/clock";
import { isPaidFor, isPartMonth } from "../../domain/employees/employment";
import { Problem } from "../../domain/errors";
import { companyRates, lastDayOf, ratesLabel } from "../../domain/payroll/pack";
import {
  calculateRun,
  findFinaliseProblem,
  type PastRun,
  type PayrollPreview,
  type SavedPayslip,
} from "../../domain/payroll/run";
import { serializePayrollSettings } from "../../domain/payroll/settings";
import type { PayItemLine } from "../../domain/payroll/types";
import type { Actor } from "../../domain/permissions/permissions";
import { getTimeZone } from "../attendance/attendance";
import { getPayrollCompany, getSavedRates } from "../companies/settings";
import { getConfig } from "../config";
import { payRuns, payslips } from "../db/schema";
import type { Transaction } from "../db/transaction";
import { loadPeople } from "../employees/employees";

async function findRun(tx: Transaction, actor: Actor, period: string) {
  const [run] = await tx
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.companyId, actor.companyId), eq(payRuns.period, period)));
  return run;
}

async function calculate(tx: Transaction, actor: Actor, period: string) {
  const { pack, currency, isTraining } = await getPayrollCompany(tx, actor);
  if (!pack || !currency) {
    throw new Problem("conflict", "payroll_unavailable", "Payroll is not available for your company's country yet.");
  }
  // The month's last day decides which rates and salaries apply.
  const day = lastDayOf(period);
  const rates = companyRates(pack, await getSavedRates(tx, actor), day);
  const people = (await loadPeople(tx, actor, day))
    .filter(({ person }) => isPaidFor(person, `${period}-01`, day))
    .map(({ person, terms, items }) => ({
      person,
      jobTitle: terms.jobTitle,
      basicCents: terms.basicSalaryMinor,
      items: items.map((item): PayItemLine => ({
        name: item.name,
        kind: item.kind,
        taxable: item.taxable,
        reducesTaxable: item.reducesTaxable,
        amountCents: item.amountMinor,
      })),
    }));

  const partMonth = people
    .filter(({ person }) => isPartMonth(person, `${period}-01`, day))
    .map(({ person }) => person.fullName);
  const { rows, totals } = calculateRun(people, rates.settings, pack.periodsPerYear);
  const problem = findFinaliseProblem({
    period,
    currentPeriod: localDay(new Date(), await getTimeZone(tx, actor)).slice(0, 7),
    isLive: getConfig().appEnv === "live",
    isTraining,
    packStatus: pack.status,
    missingRates: rates.missing,
    rows: rows.map(({ person, slip }) => ({ fullName: person.person.fullName, netMinor: slip.netCents })),
  });
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ period, currency, pack: pack.id, settings: rates.settings, rows }))
    .digest("hex");
  return { pack, currency, isTraining, rates, rows, totals, partMonth, problem, fingerprint };
}

// A finished month shows what was really saved. Today's employees and rates
// may be different.
async function readFinishedRun(
  tx: Transaction, actor: Actor, run: typeof payRuns.$inferSelect
): Promise<PayrollPreview> {
  return {
    period: run.period,
    currency: run.currency,
    finalized: true,
    fingerprint: "",
    problem: null,
    missingRates: [],
    changedRates: [],
    partMonth: [],
    rows: (await listPayslips(tx, actor, run.period)).map((slip) => ({
      employeeId: slip.employeeId,
      fullName: slip.fullName,
      grossMinor: slip.grossMinor,
      payeMinor: slip.payeMinor,
      employeeContributionMinor: slip.employeeContributionMinor,
      netMinor: slip.netMinor,
      employerCostMinor: slip.employerCostMinor,
    })),
    totals: {
      grossMinor: run.totalGrossMinor,
      payeMinor: run.totalPayeMinor,
      employeeContributionMinor: run.totalEmployeeContributionMinor,
      netMinor: run.totalNetMinor,
      employerCostMinor: run.totalEmployerCostMinor,
    },
  };
}

export async function previewPayroll(tx: Transaction, actor: Actor, period: string): Promise<PayrollPreview> {
  const finished = await findRun(tx, actor, period);
  if (finished) return readFinishedRun(tx, actor, finished);

  const run = await calculate(tx, actor, period);
  return {
    period,
    currency: run.currency,
    finalized: false,
    fingerprint: run.fingerprint,
    problem: run.problem,
    missingRates: run.rates.missing,
    changedRates: run.rates.changed,
    partMonth: run.partMonth,
    rows: run.rows.map(({ person: { person }, slip }) => ({
      employeeId: person.id,
      fullName: person.fullName,
      grossMinor: slip.grossCents,
      payeMinor: slip.payeCents,
      employeeContributionMinor: slip.employeeContributionCents,
      netMinor: slip.netCents,
      employerCostMinor: slip.employerCostCents,
    })),
    totals: run.totals,
  };
}

export async function finalisePayroll(
  tx: Transaction,
  actor: Actor,
  input: { period: string; fingerprint: string }
) {
  const { period } = input;
  const alreadyDone = { period, alreadyFinalized: true };
  if (await findRun(tx, actor, period)) return alreadyDone;

  const run = await calculate(tx, actor, period);
  if (run.problem) throw new Problem("conflict", "cannot_finalize", run.problem);
  if (run.fingerprint !== input.fingerprint) {
    throw new Problem(
      "conflict",
      "figures_changed",
      "Employees, pay items or rates changed after you opened this page. Check the new figures, then finalize again."
    );
  }

  const label = ratesLabel(run.pack, run.isTraining);
  // If someone else finalises at the same moment, this waits for them and
  // then inserts nothing.
  const [saved] = await tx
    .insert(payRuns)
    .values({
      companyId: actor.companyId,
      period,
      countryCode: run.pack.countryCode,
      currency: run.currency,
      packId: run.pack.id,
      packStatus: run.pack.status,
      ratesLabel: label,
      calculationSettings: serializePayrollSettings(run.rates.settings),
      employeeCount: run.rows.length,
      totalGrossMinor: run.totals.grossMinor,
      totalPayeMinor: run.totals.payeMinor,
      totalEmployeeContributionMinor: run.totals.employeeContributionMinor,
      totalNetMinor: run.totals.netMinor,
      totalEmployerCostMinor: run.totals.employerCostMinor,
      createdBy: actor.uid,
    })
    .onConflictDoNothing({ target: [payRuns.companyId, payRuns.period] })
    .returning({ id: payRuns.id });
  if (!saved) return alreadyDone;

  const rows = run.rows.map(({ person: { person, jobTitle }, slip }) => ({
    companyId: actor.companyId,
    payRunId: saved.id,
    employeeId: person.id,
    period,
    currency: run.currency,
    fullName: person.fullName,
    jobTitle,
    idNumber: person.idNumber,
    startDate: person.startDate,
    dateOfBirth: person.dateOfBirth,
    taxNumber: person.taxNumber,
    paypoint: person.paypoint,
    grade: person.grade,
    costCentre: person.costCentre,
    basicMinor: slip.basicCents,
    extraTaxableEarningsMinor: slip.extraTaxableEarningsCents,
    extraNonTaxableEarningsMinor: slip.extraNonTaxableEarningsCents,
    grossMinor: slip.grossCents,
    taxableMinor: slip.taxableCents,
    payeMinor: slip.payeCents,
    employeeContributionMinor: slip.employeeContributionCents,
    employerContributionMinor: slip.employerContributionCents,
    otherDeductionsMinor: slip.otherDeductionsCents,
    netMinor: slip.netCents,
    employerCostMinor: slip.employerCostCents,
    lines: slip.lines.map(({ amountCents, ...line }) => ({ ...line, amountMinor: amountCents })),
    ratesLabel: label,
  }));
  // PostgreSQL limits how many values one statement can hold.
  for (let start = 0; start < rows.length; start += 500) {
    await tx.insert(payslips).values(rows.slice(start, start + 500));
  }
  return { period, alreadyFinalized: false };
}

// Every finished month, newest first. The figures were saved with the run.
export async function listRuns(tx: Transaction, actor: Actor): Promise<PastRun[]> {
  return tx
    .select({
      period: payRuns.period,
      currency: payRuns.currency,
      employeeCount: payRuns.employeeCount,
      grossMinor: payRuns.totalGrossMinor,
      netMinor: payRuns.totalNetMinor,
      employerCostMinor: payRuns.totalEmployerCostMinor,
    })
    .from(payRuns)
    .where(eq(payRuns.companyId, actor.companyId))
    .orderBy(desc(payRuns.period));
}

const payslipColumns = {
  id: payslips.id,
  employeeId: payslips.employeeId,
  period: payslips.period,
  currency: payslips.currency,
  fullName: payslips.fullName,
  jobTitle: payslips.jobTitle,
  idNumber: payslips.idNumber,
  startDate: payslips.startDate,
  dateOfBirth: payslips.dateOfBirth,
  taxNumber: payslips.taxNumber,
  paypoint: payslips.paypoint,
  grade: payslips.grade,
  costCentre: payslips.costCentre,
  basicMinor: payslips.basicMinor,
  grossMinor: payslips.grossMinor,
  taxableMinor: payslips.taxableMinor,
  payeMinor: payslips.payeMinor,
  employeeContributionMinor: payslips.employeeContributionMinor,
  employerContributionMinor: payslips.employerContributionMinor,
  otherDeductionsMinor: payslips.otherDeductionsMinor,
  netMinor: payslips.netMinor,
  employerCostMinor: payslips.employerCostMinor,
  lines: payslips.lines,
  ratesLabel: payslips.ratesLabel,
};

export async function listPayslips(tx: Transaction, actor: Actor, period: string) {
  return (await tx
    .select(payslipColumns)
    .from(payslips)
    .where(and(eq(payslips.companyId, actor.companyId), eq(payslips.period, period)))
    .orderBy(asc(payslips.fullName), asc(payslips.id))) as SavedPayslip[];
}

export async function getPayslip(tx: Transaction, actor: Actor, period: string, employeeId: string) {
  const [payslip] = await tx
    .select(payslipColumns)
    .from(payslips)
    .where(and(
      eq(payslips.companyId, actor.companyId),
      eq(payslips.period, period),
      eq(payslips.employeeId, employeeId)
    ));
  if (!payslip) throw new Problem("not_found", "not_found", "Payslip not found.");
  return payslip as SavedPayslip;
}

// The employee comes from the sign-in, never from the request.
export async function listOwnPayslips(tx: Transaction, actor: Actor) {
  if (!actor.employeeId) return [];
  return (await tx
    .select(payslipColumns)
    .from(payslips)
    .where(and(eq(payslips.companyId, actor.companyId), eq(payslips.employeeId, actor.employeeId)))
    .orderBy(desc(payslips.period))) as SavedPayslip[];
}
