import { describe, expect, it } from "vitest";
import {
  calculateYearToDateTotals,
  createPayslipPdf,
} from "./downloadPayslip";

describe("createPayslipPdf", () => {
  it("creates a valid PDF for a payslip", () => {
    const pdf = createPayslipPdf("Arcurate Ltd", "2026-03", {
      fullName: "Asha Mkhonta",
      jobTitle: "Accountant",
      basicCents: 2500000,
      lines: [
        {
          name: "Transport allowance",
          kind: "earning",
          taxable: false,
          amountCents: 120000,
        },
      ],
      grossCents: 2620000,
      payeCents: 150000,
      employeeContributionCents: 50000,
      employerContributionCents: 50000,
      netCents: 2420000,
      ratesVersion: "EXAMPLE",
      yearToDate: {
        grossCents: 2620000,
        employeeContributionCents: 50000,
        employerContributionCents: 50000,
        otherDeductionsCents: 0,
        payeCents: 150000,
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

  it("marks estimated payroll PDFs", () => {
    const pdf = createPayslipPdf("Acme", "2026-11", {
      fullName: "Employee",
      jobTitle: "Staff",
      grossCents: 1000000,
      payeCents: 134625,
      employeeContributionCents: 21500,
      employerContributionCents: 21500,
      netCents: 843875,
      ratesVersion: "ESTIMATE-PAYROLL",
    });
    expect(pdf.output()).toContain("PAYROLL ESTIMATE - verify before real pay");
  });
});

describe("calculateYearToDateTotals", () => {
  it("sums finalized payslips through the selected period in the same year", () => {
    const makePayslip = (
      period: string,
      grossCents: number,
      deductionCents: number
    ) => ({
      period,
      fullName: "Asha Mkhonta",
      jobTitle: "Accountant",
      basicCents: grossCents,
      grossCents,
      payeCents: 100,
      employeeContributionCents: 50,
      employerContributionCents: 50,
      netCents: grossCents - 200,
      ratesVersion: "2026-v1",
      lines: [
        {
          name: "Other deduction",
          kind: "deduction" as const,
          taxable: false,
          amountCents: deductionCents,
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
      grossCents: 3000,
      employeeContributionCents: 100,
      employerContributionCents: 100,
      otherDeductionsCents: 100,
      payeCents: 200,
    });
  });
});
