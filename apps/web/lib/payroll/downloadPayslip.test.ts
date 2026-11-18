import { describe, expect, it } from "vitest";
import { createPayslipPdf } from "./downloadPayslip";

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
    });

    expect(pdf.output()).toMatch(/^%PDF-/);
  });
});
