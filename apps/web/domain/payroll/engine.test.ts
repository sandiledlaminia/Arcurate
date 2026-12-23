import { describe, it, expect } from "vitest";
import {
  calculateAnnualTax,
  calculatePaye,
  calculateContribution,
  calculatePayslip,
} from "./engine";
import type { PayeTable, ContributionRule, PayslipInput } from "./types";
import { ESWATINI } from "../countries/eswatini";
import { officialRates } from "./pack";

const createDefaultPayrollSettings = () => officialRates(ESWATINI, "2026-11-30").settings;

// EXAMPLE NUMBERS ONLY. These are not real Eswatini rates.
// They exist so we can check that the maths works.
const exampleTable: PayeTable = {
  brackets: [
    { upTo: 10_000_000, rate: 0.1 }, // up to E100,000 a year
    { upTo: 20_000_000, rate: 0.2 }, // E100,000 to E200,000
    { upTo: null, rate: 0.3 }, // above E200,000
  ],
  annualRebateCents: 0,
};

const exampleContribution: ContributionRule = {
  rate: 0.05,
  monthlyCeilingCents: 200_000, // E2,000 cap on the pay it applies to
};

describe("calculateAnnualTax", () => {
  it("taxes income inside the first band only", () => {
    // E60,000 a year: 10% of 6,000,000 cents = 600,000
    expect(calculateAnnualTax(6_000_000, exampleTable.brackets)).toBe(600_000);
  });

  describe("ERS-based monthly payroll estimates", () => {
    const settings = createDefaultPayrollSettings();
    const input: PayslipInput = {
      basicCents: 1_000_000,
      items: [],
      periodsPerYear: 12,
      ...settings,
    };

    it("matches the calculator at each tax band when ENPF is not deducted", () => {
      const calculatorInputs = [
        [100_000, 0],
        [1_000_000, 140_000],
        [1_500_000, 277_500],
        [2_000_000, 437_500],
      ];
      for (const [basicCents, payeCents] of calculatorInputs) {
        expect(calculatePayslip({
          ...input,
          basicCents,
          contributionReducesTaxable: false,
        }).payeCents).toBe(payeCents);
      }
    });

    it("deducts capped employee ENPF before tax in guide mode", () => {
      const slip = calculatePayslip(input);
      expect(slip.employeeContributionCents).toBe(21_500);
      expect(slip.employerContributionCents).toBe(21_500);
      expect(slip.taxableCents).toBe(978_500);
      expect(slip.payeCents).toBe(134_625);
      expect(slip.netCents).toBe(843_875);
    });

    it("uses actual wages below the ENPF ceiling", () => {
      const slip = calculatePayslip({ ...input, basicCents: 100_000 });
      expect(slip.employeeContributionCents).toBe(5_000);
      expect(slip.payeCents).toBe(0);
    });

    it("only subtracts marked allowable deductions from taxable pay", () => {
      const slip = calculatePayslip({
        ...input,
        contributionReducesTaxable: false,
        items: [
          { name: "Pension", kind: "deduction", taxable: false, reducesTaxable: true, amountCents: 100_000 },
          { name: "Loan", kind: "deduction", taxable: false, amountCents: 50_000 },
        ],
      });
      expect(slip.taxableCents).toBe(900_000);
      expect(slip.payeCents).toBe(115_000);
      expect(slip.otherDeductionsCents).toBe(150_000);
      expect(slip.netCents).toBe(713_500);
    });

    it("matches the calculator for combined earnings and allowable deductions", () => {
      const slip = calculatePayslip({
        ...input,
        contributionReducesTaxable: false,
        items: [
          { name: "Overtime", kind: "earning", taxable: true, amountCents: 100_000 },
          { name: "Bonus", kind: "earning", taxable: true, amountCents: 200_000 },
          { name: "Benefits and allowances", kind: "earning", taxable: true, amountCents: 700_000 },
          { name: "Allowable deduction", kind: "deduction", taxable: false, reducesTaxable: true, amountCents: 100_000 },
        ],
      });
      expect(slip.taxableCents).toBe(1_900_000);
      expect(slip.payeCents).toBe(404_500);
    });

    it("clamps taxable pay to zero when allowable deductions exceed earnings", () => {
      const slip = calculatePayslip({
        ...input,
        items: [{ name: "Pension", kind: "deduction", taxable: false, reducesTaxable: true, amountCents: 2_000_000 }],
      });
      expect(slip.taxableCents).toBe(0);
      expect(slip.payeCents).toBe(0);
    });
  });

  it("taxes each slice at its own rate across two bands", () => {
    // E120,000: 10% of first E100,000 + 20% of next E20,000 = E14,000
    expect(calculateAnnualTax(12_000_000, exampleTable.brackets)).toBe(1_400_000);
  });

  it("returns zero for zero income", () => {
    expect(calculateAnnualTax(0, exampleTable.brackets)).toBe(0);
  });
});

describe("calculatePaye", () => {
  it("divides the annual tax across 12 months", () => {
    // E5,000 a month = E60,000 a year -> E6,000 tax -> E500 a month
    expect(calculatePaye(500_000, 12, exampleTable)).toBe(50_000);
  });

  it("rounds to the nearest cent", () => {
    // E10,000 a month -> E14,000 tax a year -> 116,666.67 cents -> 116,667
    expect(calculatePaye(1_000_000, 12, exampleTable)).toBe(116_667);
  });

  it("never goes below zero when the rebate exceeds the tax", () => {
    const bigRebate: PayeTable = { ...exampleTable, annualRebateCents: 1_000_000 };
    expect(calculatePaye(500_000, 12, bigRebate)).toBe(0);
  });
});

describe("calculateContribution", () => {
  it("applies the cap", () => {
    // 5% of the E2,000 ceiling = E100 = 10,000 cents
    expect(calculateContribution(1_000_000, exampleContribution)).toBe(10_000);
  });

  it("applies the full rate when there is no cap", () => {
    expect(
      calculateContribution(1_000_000, { rate: 0.05, monthlyCeilingCents: null })
    ).toBe(50_000);
  });

  it("uses actual pay when it is below the cap", () => {
    // E1,000 pay, 5% = E50
    expect(calculateContribution(100_000, exampleContribution)).toBe(5_000);
  });
});

describe("calculatePayslip", () => {
  // The starting point for every test: E10,000 basic, no pay items.
  // Each test copies this and changes only what it is testing.
  const base: PayslipInput = {
    basicCents: 1_000_000,
    items: [],
    periodsPerYear: 12,
    paye: exampleTable,
    employeeContribution: exampleContribution,
    employerContribution: exampleContribution,
    contributionReducesTaxable: false,
    contributionBase: "basic",
  };

  it("works out gross to net with no pay items", () => {
    const slip = calculatePayslip(base);
    expect(slip.grossCents).toBe(1_000_000);
    expect(slip.taxableCents).toBe(1_000_000);
    expect(slip.payeCents).toBe(116_667);
    expect(slip.employeeContributionCents).toBe(10_000);
    expect(slip.netCents).toBe(873_333); // 1,000,000 - 116,667 - 10,000
    expect(slip.employerCostCents).toBe(1_010_000);
  });

  it("lowers the tax when contributions reduce taxable pay", () => {
    const slip = calculatePayslip({ ...base, contributionReducesTaxable: true });
    expect(slip.taxableCents).toBe(990_000);
    expect(slip.payeCents).toBe(114_667);
  });

  it("adds a taxable allowance to gross and to taxable pay", () => {
    // E10,000 basic + E1,000 transport = E11,000 -> E132,000 a year
    // Tax: 10% of 10,000,000 = 1,000,000 + 20% of 3,200,000 = 640,000 -> 1,640,000
    // 1,640,000 / 12 = 136,666.67 -> 136,667
    const slip = calculatePayslip({
      ...base,
      items: [
        { name: "Transport allowance", kind: "earning", taxable: true, amountCents: 100_000 },
      ],
    });
    expect(slip.grossCents).toBe(1_100_000);
    expect(slip.taxableCents).toBe(1_100_000);
    expect(slip.payeCents).toBe(136_667);
    expect(slip.netCents).toBe(953_333); // 1,100,000 - 136,667 - 10,000
    expect(slip.employerCostCents).toBe(1_110_000);
  });

  it("adds a non-taxable allowance to gross but not to taxable pay", () => {
    const slip = calculatePayslip({
      ...base,
      items: [
        { name: "Uniform allowance", kind: "earning", taxable: false, amountCents: 50_000 },
      ],
    });
    expect(slip.grossCents).toBe(1_050_000);
    expect(slip.taxableCents).toBe(1_000_000); // unchanged
    expect(slip.payeCents).toBe(116_667); // unchanged
    expect(slip.netCents).toBe(923_333); // 1,050,000 - 116,667 - 10,000
  });

  it("takes a deduction off after tax without changing the tax", () => {
    const slip = calculatePayslip({
      ...base,
      items: [
        { name: "Loan repayment", kind: "deduction", taxable: false, amountCents: 50_000 },
      ],
    });
    expect(slip.grossCents).toBe(1_000_000);
    expect(slip.payeCents).toBe(116_667); // unchanged
    expect(slip.otherDeductionsCents).toBe(50_000);
    expect(slip.netCents).toBe(823_333); // 1,000,000 - 116,667 - 10,000 - 50,000
  });

  it("adds several items together", () => {
    // Two taxable earnings (60,000 + 40,000) behave like one of 100,000
    const slip = calculatePayslip({
      ...base,
      items: [
        { name: "Transport", kind: "earning", taxable: true, amountCents: 60_000 },
        { name: "Overtime", kind: "earning", taxable: true, amountCents: 40_000 },
      ],
    });
    expect(slip.grossCents).toBe(1_100_000);
    expect(slip.payeCents).toBe(136_667);
  });

  it("works out the provident fund on basic only when set to basic", () => {
    // E1,000 basic + E500 taxable allowance. 5% of basic = 5,000
    const slip = calculatePayslip({
      ...base,
      basicCents: 100_000,
      contributionBase: "basic",
      items: [{ name: "Allowance", kind: "earning", taxable: true, amountCents: 50_000 }],
    });
    expect(slip.employeeContributionCents).toBe(5_000);
  });

  it("works out the provident fund on all earnings when set to gross", () => {
    // Same pay, but 5% of gross (150,000) = 7,500
    const slip = calculatePayslip({
      ...base,
      basicCents: 100_000,
      contributionBase: "gross",
      items: [{ name: "Allowance", kind: "earning", taxable: true, amountCents: 50_000 }],
    });
    expect(slip.employeeContributionCents).toBe(7_500);
  });

  it("combines contribution-reduces-taxable with a taxable allowance", () => {
    // Taxable = 1,100,000 - 10,000 = 1,090,000 -> 13,080,000 a year
    // Tax: 1,000,000 + 20% of 3,080,000 (616,000) = 1,616,000 -> /12 = 134,667
    const slip = calculatePayslip({
      ...base,
      contributionReducesTaxable: true,
      items: [{ name: "Transport", kind: "earning", taxable: true, amountCents: 100_000 }],
    });
    expect(slip.taxableCents).toBe(1_090_000);
    expect(slip.payeCents).toBe(134_667);
    expect(slip.netCents).toBe(955_333); // 1,100,000 - 134,667 - 10,000
  });
});