import { jsPDF } from "jspdf";

type PayslipLine = {
  name: string;
  kind: "earning" | "deduction";
  taxable: boolean;
  amountCents: number;
};

export type PayslipPdfData = {
  fullName: string;
  jobTitle: string;
  basicCents?: number;
  lines?: PayslipLine[];
  grossCents: number;
  payeCents: number;
  employeeContributionCents: number;
  employerContributionCents: number;
  netCents: number;
  ratesVersion: string;
};

function formatMoney(cents: number) {
  return `E ${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPeriod(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function createPayslipPdf(
  companyName: string,
  period: string,
  payslip: PayslipPdfData
) {
  const pdf = new jsPDF();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 18;
  let y = 22;

  const addSection = (label: string) => {
    if (y > 265) {
      pdf.addPage();
      y = 20;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(label, margin, y);
    y += 8;
  };

  const addRow = (label: string, value: string, bold = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(10);
    const labelLines = pdf.splitTextToSize(
      label,
      pageWidth - 2 * margin - 42
    ) as string[];
    const rowHeight = Math.max(7, labelLines.length * 5);
    if (y + rowHeight > 277) {
      pdf.addPage();
      y = 20;
    }
    pdf.text(labelLines, margin, y);
    pdf.text(value, pageWidth - margin, y, { align: "right" });
    y += rowHeight;
  };

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text(companyName || "Payslip", margin, y);
  y += 9;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(`Payslip for ${formatPeriod(period)}`, margin, y);
  y += 12;

  pdf.setFont("helvetica", "bold");
  pdf.text(`Employee: ${payslip.fullName}`, margin, y);
  y += 7;
  pdf.setFont("helvetica", "normal");
  pdf.text(`Job title: ${payslip.jobTitle}`, margin, y);
  y += 12;

  if (payslip.ratesVersion.includes("EXAMPLE")) {
    pdf.setFont("helvetica", "bold");
    pdf.text("EXAMPLE RATES - not a valid payslip", margin, y);
    y += 10;
  }

  const earningLines = (payslip.lines ?? []).filter(
    (line) => line.kind === "earning"
  );
  const deductionLines = (payslip.lines ?? []).filter(
    (line) => line.kind === "deduction"
  );

  addSection("Earnings");
  addRow("Basic salary", formatMoney(payslip.basicCents ?? payslip.grossCents));
  earningLines.forEach((line) => {
    addRow(
      `${line.name}${line.taxable ? "" : " (not taxable)"}`,
      formatMoney(line.amountCents)
    );
  });
  addRow("Gross pay", formatMoney(payslip.grossCents), true);

  y += 5;
  addSection("Deductions");
  addRow("PAYE", formatMoney(payslip.payeCents));
  addRow(
    "Provident fund (employee)",
    formatMoney(payslip.employeeContributionCents)
  );
  deductionLines.forEach((line) => {
    addRow(line.name, formatMoney(line.amountCents));
  });
  addRow("Net pay", formatMoney(payslip.netCents), true);

  y += 5;
  addRow(
    "Employer provident fund contribution (not deducted from pay)",
    formatMoney(payslip.employerContributionCents)
  );

  return pdf;
}

export function downloadPayslipPdf(
  companyName: string,
  period: string,
  payslip: PayslipPdfData
) {
  const pdf = createPayslipPdf(companyName, period, payslip);
  const safeName = payslip.fullName.replace(/[^\w.-]+/g, "_");
  pdf.save(`payslip_${period}_${safeName}.pdf`);
}
