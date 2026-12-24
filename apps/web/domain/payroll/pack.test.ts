import { describe, expect, it } from "vitest";
import { ESWATINI } from "../countries/eswatini";
import { calculatePayslip } from "./engine";
import { companyRates, lastDayOf, officialRates, payslipWarning, ratesLabel } from "./pack";
import { calculateRun, findFinaliseProblem } from "./run";

const ceiling = (day: string) => officialRates(ESWATINI, day).settings.employeeContribution.monthlyCeilingCents;

describe("Eswatini rates", () => {
  it("takes E230 from the employee and E230 from the employer from January 2027", () => {
    const slip = (day: string, basicCents: number) =>
      calculatePayslip({ basicCents, items: [], periodsPerYear: 12, ...officialRates(ESWATINI, day).settings });
    expect(slip("2026-12-31", 460_000)).toMatchObject({ employeeContributionCents: 21_500, employerContributionCents: 21_500 });
    for (const pay of [460_000, 2_000_000]) {
      const { employeeContributionCents, employerContributionCents } = slip("2027-01-31", pay);
      expect([employeeContributionCents, employerContributionCents]).toEqual([23_000, 23_000]);
      expect(employeeContributionCents + employerContributionCents).toBe(46_000);
    }
    expect(slip("2027-01-31", 300_000).employeeContributionCents).toBe(15_000);
  });

  it("changes the ceiling each January, as in the ENPF notice", () => {
    expect([2025, 2026, 2027, 2028, 2029].map((year) => ceiling(`${year}-06-30`)))
      .toEqual([400_000, 430_000, 460_000, 490_000, 520_000]);
  });

  it("says when no official rate exists, and uses the nearest", () => {
    expect(officialRates(ESWATINI, "2029-12-31").missing).toEqual([]);
    expect(officialRates(ESWATINI, "2030-01-31").missing).toEqual(["ENPF"]);
    expect(ceiling("2030-01-31")).toBe(520_000);
    expect(officialRates(ESWATINI, "2013-06-30").missing).toEqual(["PAYE", "ENPF"]);
  });

  it("gives every rate a source and dates that do not overlap", () => {
    for (const rates of [ESWATINI.paye, ESWATINI.contributions]) {
      rates.forEach((rate, index) => {
        expect(rate.source).not.toBe("");
        const next = rates[index + 1];
        if (next) expect(rate.validTo! < next.validFrom).toBe(true);
      });
    }
  });

  it("stays marked as an estimate while it is a draft", () => {
    expect(ratesLabel(ESWATINI, false)).toContain("ESTIMATE");
    expect(ratesLabel({ ...ESWATINI, status: "verified" }, false)).not.toContain("ESTIMATE");
  });

  it("marks every training payslip, even with verified rates", () => {
    for (const status of ["draft", "verified"] as const) {
      expect(payslipWarning(ratesLabel({ ...ESWATINI, status }, true))).toMatch(/^TRAINING ONLY/);
    }
    expect(payslipWarning(ratesLabel(ESWATINI, false))).toMatch(/^PAYROLL ESTIMATE/);
    expect(payslipWarning(ratesLabel({ ...ESWATINI, status: "verified" }, false))).toBeNull();
  });
});

describe("a company's own rates", () => {
  const asOf = "2026-12-15";
  const saved = () => ({ asOf, settings: officialRates(ESWATINI, asOf).settings });

  it("still follow the new ceiling when something else was changed", () => {
    const own = saved();
    own.settings.contributionBase = "gross";
    const rates = companyRates(ESWATINI, own, "2027-01-31");
    expect(rates.settings.contributionBase).toBe("gross");
    expect(rates.settings.employeeContribution.monthlyCeilingCents).toBe(460_000);
    expect(rates.changed).toEqual(["pay the contribution is based on"]);
  });

  it("keep the values the company changed", () => {
    const own = saved();
    own.settings.employeeContribution.monthlyCeilingCents = null;
    own.settings.paye.brackets[0].rate = 0.21;
    const rates = companyRates(ESWATINI, own, "2027-01-31");
    expect(rates.settings.employeeContribution.monthlyCeilingCents).toBeNull();
    expect(rates.settings.employerContribution.monthlyCeilingCents).toBe(460_000);
    expect(rates.settings.paye.brackets[0].rate).toBe(0.21);
    expect(rates.changed).toEqual(["PAYE bands and rebate", "employee ENPF ceiling"]);
  });

  it("ignore tiny rounding from typed percentages", () => {
    const own = saved();
    own.settings.employeeContribution.rate = 0.05 + 1e-17;
    own.settings.paye.brackets[3].rate = (0.33 * 100) / 100;
    expect(companyRates(ESWATINI, own, asOf).changed).toEqual([]);
  });
});

describe("a payroll run", () => {
  it("adds up every payslip", () => {
    const { rows, totals } = calculateRun(
      [{ basicCents: 1_000_000, items: [] }, { basicCents: 500_000, items: [] }],
      officialRates(ESWATINI, "2026-11-30").settings,
      12
    );
    expect(totals.netMinor).toBe(rows[0].slip.netCents + rows[1].slip.netCents);
    expect(totals.grossMinor).toBe(1_500_000);
  });

  it("finds the last day of a month", () => {
    expect([lastDayOf("2028-02"), lastDayOf("2027-02"), lastDayOf("2026-12")])
      .toEqual(["2028-02-29", "2027-02-28", "2026-12-31"]);
  });

  const good = {
    period: "2027-01", currentPeriod: "2027-01", isLive: false, isTraining: false, packStatus: "draft" as const, missingRates: [] as string[],
    rows: [{ fullName: "A", netMinor: 1 }],
  };
  it("can be finalised with draft rates, except in live", () => {
    expect(findFinaliseProblem(good)).toBeNull();
    expect(findFinaliseProblem({ ...good, isLive: true })).toMatch(/must verify/);
    expect(findFinaliseProblem({ ...good, isLive: true, isTraining: true })).toBeNull();
    expect(findFinaliseProblem({ ...good, isLive: true, packStatus: "verified" })).toBeNull();
  });
  it("cannot be finalised when something is wrong", () => {
    expect(findFinaliseProblem({ ...good, currentPeriod: "2026-12" })).toMatch(/not started yet/);
    expect(findFinaliseProblem({ ...good, currentPeriod: "2027-02" })).toBeNull();
    expect(findFinaliseProblem({ ...good, rows: [] })).toMatch(/No active employees/);
    expect(findFinaliseProblem({ ...good, missingRates: ["ENPF"] })).toMatch(/no official ENPF rate/);
    expect(findFinaliseProblem({ ...good, rows: [{ fullName: "Sipho", netMinor: -1 }] })).toMatch(/higher than pay for Sipho/);
  });
});
