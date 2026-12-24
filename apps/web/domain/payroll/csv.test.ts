import { expect, it } from "vitest";
import { payrollCsv } from "./csv";

const row = {
  employeeId: "1", fullName: "Nomsa Example", grossMinor: 1050000, payeMinor: 147125,
  employeeContributionMinor: 21500, netMinor: 871375, employerCostMinor: 1071500,
};
const lines = (fullName: string, finalized = true) =>
  payrollCsv({ period: "2026-12", currency: "SZL", finalized, rows: [{ ...row, fullName }] }, "ENPF").split("\r\n");

it("writes plain numbers that add up", () => {
  expect(lines("Nomsa Example")).toEqual([
    "Month,Status,Employee,Currency,Gross pay,PAYE,ENPF,Other deductions,Net pay,Cost to company",
    "2026-12,Finalized,Nomsa Example,SZL,10500.00,1471.25,215.00,100.00,8713.75,10715.00",
    "",
  ]);
});

it("marks a month that has not been run", () => {
  expect(lines("Nomsa Example", false)[1]).toContain("2026-12,Not run yet,");
});

it("keeps commas and quotes in a name, and never lets a name become a formula", () => {
  expect(lines('Dlamini, "Sipho"')[1]).toContain(',"Dlamini, ""Sipho""",');
  expect(lines("=1+1")[1]).toContain(",'=1+1,");
});
