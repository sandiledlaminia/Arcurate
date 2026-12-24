// Turns a month of payroll into a file that Excel and other spreadsheets open.

import { plainAmount } from "../money/money";
import type { PayrollPreview } from "./run";

// A spreadsheet runs text that starts with one of these as a formula, so a
// name such as "=1+1" gets a quote mark in front.
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function payrollCsv(
  payroll: Pick<PayrollPreview, "period" | "currency" | "finalized" | "rows">,
  fundName: string
): string {
  const header = [
    "Month", "Status", "Employee", "Currency", "Gross pay", "PAYE", fundName, "Other deductions", "Net pay", "Cost to company",
  ].map(cell);
  const lines = payroll.rows.map((row) => [
    payroll.period,
    payroll.finalized ? "Finalized" : "Not run yet",
    cell(row.fullName),
    payroll.currency,
    ...[
      row.grossMinor,
      row.payeMinor,
      row.employeeContributionMinor,
      row.grossMinor - row.payeMinor - row.employeeContributionMinor - row.netMinor,
      row.netMinor,
      row.employerCostMinor,
    ].map((minor) => plainAmount(minor, payroll.currency)),
  ]);
  return [header, ...lines].map((line) => line.join(",")).join("\r\n") + "\r\n";
}
