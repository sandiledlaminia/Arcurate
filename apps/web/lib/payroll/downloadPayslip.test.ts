import { describe, expect, it } from "vitest";
import {
  calculateYearToDateTotals,
  createPayslipPdf,
  fitInside,
} from "./downloadPayslip";

describe("createPayslipPdf", () => {
  it("creates a valid PDF for a payslip", async () => {
    const pdf = await createPayslipPdf("Arcurate Ltd", "2026-03", {
      fullName: "Asha Mkhonta",
      currency: "SZL",
      jobTitle: "Accountant",
      basicMinor: 2500000,
      lines: [
        {
          name: "Transport allowance",
          kind: "earning",
          taxable: false,
          amountMinor: 120000,
        },
      ],
      grossMinor: 2620000,
      payeMinor: 150000,
      employeeContributionMinor: 50000,
      employerContributionMinor: 50000,
      netMinor: 2420000,
      ratesLabel: "EXAMPLE",
      yearToDate: {
        grossMinor: 2620000,
        employeeContributionMinor: 50000,
        employerContributionMinor: 50000,
        otherDeductionsMinor: 0,
        payeMinor: 150000,
      },
    });

    const output = pdf.output();
    expect(output).toMatch(/^%PDF-/);
    expect(output).toContain("(EARNINGS)");
    expect(output).toContain("(DEDUCTIONS)");
    expect(output).toContain("(YTD TOTALS)");
    expect(output).toContain("EXAMPLE RATES - not a valid payslip");
    expect(pdf.internal.pageSize.getWidth()).toBeGreaterThan(
      pdf.internal.pageSize.getHeight()
    );
  });

  it("marks estimated payroll PDFs", async () => {
    const pdf = await createPayslipPdf("Acme", "2026-11", {
      fullName: "Employee",
      currency: "SZL",
      jobTitle: "Staff",
      grossMinor: 1000000,
      payeMinor: 134625,
      employeeContributionMinor: 21500,
      employerContributionMinor: 21500,
      netMinor: 843875,
      ratesLabel: "ESTIMATE-PAYROLL",
    });
    expect(pdf.output()).toContain("PAYROLL ESTIMATE - verify before real pay");
  });

  it("marks training PDFs as training only", async () => {
    const pdf = await createPayslipPdf("Acme", "2026-11", {
      fullName: "Employee", currency: "SZL", jobTitle: "Staff", grossMinor: 100, payeMinor: 0,
      employeeContributionMinor: 0, employerContributionMinor: 0, netMinor: 100,
      ratesLabel: "TRAINING-ESTIMATE-PAYROLL",
    });
    expect(pdf.output()).toContain("TRAINING ONLY - made-up data, not a real payslip");
    expect(pdf.output()).not.toContain("PAYROLL ESTIMATE");
  });
});

it("fits a logo in its box without stretching it", () => {
  const box = { width: 24, height: 5 };
  expect(fitInside({ width: 4000, height: 2000 }, box)).toEqual({ width: 10, height: 5 });
  expect(fitInside({ width: 4800, height: 100 }, box)).toEqual({ width: 24, height: 0.5 });
});

describe("calculateYearToDateTotals", () => {
  it("sums finalized payslips through the selected period in the same year", () => {
    const makePayslip = (
      period: string,
      grossMinor: number,
      deductionMinor: number
    ) => ({
      period,
      fullName: "Asha Mkhonta",
      currency: "SZL",
      jobTitle: "Accountant",
      basicMinor: grossMinor,
      grossMinor,
      payeMinor: 100,
      employeeContributionMinor: 50,
      employerContributionMinor: 50,
      netMinor: grossMinor - 200,
      ratesLabel: "2026-v1",
      lines: [
        {
          name: "Other deduction",
          kind: "deduction" as const,
          taxable: false,
          amountMinor: deductionMinor,
        },
      ],
    });

    expect(
      calculateYearToDateTotals(
        [
          makePayslip("2026-03", 1000, 25),
          makePayslip("2026-10", 2000, 75),
          makePayslip("2026-11", 3000, 125),
          makePayslip("2025-12", 4000, 200),
        ],
        "2026-10"
      )
    ).toEqual({
      grossMinor: 3000,
      employeeContributionMinor: 100,
      employerContributionMinor: 100,
      otherDeductionsMinor: 100,
      payeMinor: 200,
    });
  });
});
