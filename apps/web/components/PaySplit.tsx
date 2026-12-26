import { formatMoney } from "@/domain/money/money";
import type { RunTotals } from "@/domain/payroll/run";

type Pay = Pick<RunTotals, "grossMinor" | "payeMinor" | "employeeContributionMinor" | "netMinor">;

// Everything taken off that is not tax or the fund, such as a loan.
export function otherDeductions(pay: Pay) {
  return pay.grossMinor - pay.payeMinor - pay.employeeContributionMinor - pay.netMinor;
}

export const PAY_COLORS = {
  net: "var(--pay-net)",
  tax: "var(--pay-tax)",
  fund: "var(--pay-fund)",
  other: "var(--pay-other)",
};

export function PayDot({ part }: { part: keyof typeof PAY_COLORS }) {
  return <span aria-hidden="true" className="mr-1.5 inline-block h-2 w-2" style={{ backgroundColor: PAY_COLORS[part] }} />;
}

// A thin bar that shows how gross pay is divided. The same figures are written
// next to it, so nobody has to read the bar.
export default function PaySplit({ pay, currency, fundName, className = "" }: {
  pay: Pay;
  currency: string;
  fundName: string;
  className?: string;
}) {
  // With more taken off than earned, there is nothing sensible to draw.
  if (pay.grossMinor <= 0 || pay.netMinor < 0) return null;
  const parts = [
    { part: "net", label: "Net pay", minor: pay.netMinor },
    { part: "tax", label: "PAYE", minor: pay.payeMinor },
    { part: "fund", label: fundName, minor: pay.employeeContributionMinor },
    { part: "other", label: "Other deductions", minor: otherDeductions(pay) },
  ] as const;
  const shown = parts.filter(({ minor }) => minor > 0);
  const text = shown
    .map(({ label, minor }) => `${label}: ${formatMoney(minor, currency)} (${Math.round((minor / pay.grossMinor) * 100)}%)`)
    .join("\n");
  return (
    <div role="img" aria-label={text.replaceAll("\n", ", ")} title={text} className={`motion-grow flex h-5 items-center gap-0.5 ${className}`}>
      {shown.map(({ part, minor }) => (
        <span key={part} className="h-2 min-w-0.5" style={{ flex: `${minor} 1 0`, backgroundColor: PAY_COLORS[part] }} />
      ))}
    </div>
  );
}
