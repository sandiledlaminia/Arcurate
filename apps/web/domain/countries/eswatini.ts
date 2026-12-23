// Eswatini payroll rules. DRAFT: a qualified local payroll practitioner has
// not checked them. Money is in cents.

import type { DatedRate, PayrollPack } from "../payroll/pack";
import type { ContributionRule } from "../payroll/types";

const NOTICE =
  "ENPF public notice quoting Legal Notice No. 5 of 2025, https://enpf.co.sz/ (read 2026-12-24)";

// The fund takes 10% of the monthly wage up to a ceiling, half from each side.
// At the 2027 ceiling that is E230 + E230 = E460.
function fundRates(year: number, monthlyCeilingCents: number): DatedRate<{
  employee: ContributionRule;
  employer: ContributionRule;
}> {
  const rule = { rate: 0.05, monthlyCeilingCents };
  return {
    validFrom: `${year}-01-01`, validTo: `${year}-12-31`, source: NOTICE,
    value: { employee: rule, employer: rule },
  };
}

export const ESWATINI: PayrollPack = {
  id: "SZ-draft",
  countryCode: "SZ",
  status: "draft",
  periodsPerYear: 12, // monthly pay

  paye: [
    {
      // The guide labels this table 2013/14, and the tax year starts on 1 July.
      validFrom: "2013-07-01",
      validTo: null,
      source: "ERS PAYE guide, https://www.ers.org.sz/IncomeTax/Paye. Start date to be confirmed with ERS",
      value: {
        brackets: [
          { upTo: 10_000_000, rate: 0.2 },
          { upTo: 15_000_000, rate: 0.25 },
          { upTo: 20_000_000, rate: 0.3 },
          { upTo: null, rate: 0.33 },
        ],
        annualRebateCents: 820_000,
      },
    },
  ],

  // The notice ends in 2029. Add the next years when ENPF publishes them.
  contributions: [
    fundRates(2025, 400_000),
    fundRates(2026, 430_000),
    fundRates(2027, 460_000),
    fundRates(2028, 490_000),
    fundRates(2029, 520_000),
  ],

  // The wage base depends on the employee's circumstances; confirm with ENPF.
  contributionBase: "basic",
  // The ERS guide and online calculator differ on this; confirm with ERS.
  contributionReducesTaxable: true,

  text: {
    fundName: "ENPF",
    payrollWarning:
      "Payroll estimates use the ERS tax table and the ENPF ceiling for the selected month. Confirm the rates, contribution base, eligibility and individual reliefs with ERS and ENPF before real pay. Non-cash benefits and special cases are not fully supported.",
    settingsWarning:
      "Defaults use the ERS published 2013/14 four-band table and ordinary rebate, and the ENPF ceilings for 2025 to 2029. The ceiling changes by itself each January. If you enter your own value, it is used for every month until you change it back. The contribution base, eligibility, non-cash benefits and other reliefs must be verified with ERS and ENPF. This is not a complete payroll system. Finalized payroll remains unchanged.",
    ceilingHint:
      "Maximum monthly wage subject to the rate, not the contribution amount. 2026: E4,300. 2027: E4,600. Leave blank for no ceiling.",
    reducesTaxableHint:
      "On follows the ERS PAYE guide. Off matches the online calculator's observed treatment; the calculator displays E215 ENPF but does not subtract it from taxable pay. Confirm the appropriate treatment with ERS.",
    allowableDeductionHint: "when it is allowable under ERS rules",
    currencyName: "Emalangeni (E), stored in cents",
  },
  links: [
    { label: "ERS PAYE guide", url: "https://www.ers.org.sz/IncomeTax/Paye" },
    { label: "ERS calculator", url: "https://www.ers.org.sz/Calculator" },
    { label: "ENPF notice", url: "https://enpf.co.sz/" },
  ],
};
