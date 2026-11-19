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
  payslip: PayslipPdfData,
  logoDataUrl?: string
) {
  const pdf = new jsPDF();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 18;
  let y = 22;

  const addRow = (
    label: string,
    value: string,
    bold = false,
    fill: "white" | "grey" = "white"
  ) => {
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
    if (fill === "grey") {
      pdf.setFillColor(238, 242, 246);
      pdf.rect(margin, y - 5, pageWidth - 2 * margin, rowHeight + 1, "F");
    }
    pdf.setDrawColor(120);
    pdf.rect(margin, y - 5, pageWidth - 2 * margin, rowHeight + 1);
    pdf.line(pageWidth - margin - 48, y - 5, pageWidth - margin - 48, y + rowHeight - 4);
    pdf.text(labelLines, margin + 3, y);
    pdf.text(value, pageWidth - margin - 3, y, { align: "right" });
    y += rowHeight;
  };

  pdf.setDrawColor(120);
  pdf.rect(margin, 10, pageWidth - 2 * margin, 30);
  if (logoDataUrl) {
    try {
      const format = logoDataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
      pdf.addImage(logoDataUrl, format, margin + 3, 13, 34, 24);
    } catch {
      // A missing or unsupported image should not prevent the payslip PDF.
    }
  }
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(companyName || "Payslip", pageWidth - margin - 3, 21, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.text(`Payslip for ${formatPeriod(period)}`, pageWidth - margin - 3, 29, { align: "right" });
  y = 48;

  pdf.setDrawColor(120);
  pdf.rect(margin, y - 5, pageWidth - 2 * margin, 18);
  pdf.setFont("helvetica", "bold");
  pdf.text(`Employee: ${payslip.fullName}`, margin + 3, y + 2);
  pdf.setFont("helvetica", "normal");
  pdf.text(`Job title: ${payslip.jobTitle}`, margin + 3, y + 9);
  y += 20;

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

  pdf.setFillColor(220, 226, 232);
  pdf.rect(margin, y - 5, pageWidth - 2 * margin, 8, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.text("Earnings", margin + 3, y);
  y += 8;
  addRow("Basic salary", formatMoney(payslip.basicCents ?? payslip.grossCents));
  earningLines.forEach((line) => {
    addRow(
      `${line.name}${line.taxable ? "" : " (not taxable)"}`,
      formatMoney(line.amountCents)
    );
  });
  addRow("Gross pay", formatMoney(payslip.grossCents), true);

  y += 5;
  pdf.setFillColor(220, 226, 232);
  pdf.rect(margin, y - 5, pageWidth - 2 * margin, 8, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.text("Deductions", margin + 3, y);
  y += 8;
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

async function fetchLogoDataUrl(url: string): Promise<string | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

export async function downloadPayslipPdf(
  companyName: string,
  period: string,
  payslip: PayslipPdfData,
  logoUrl?: string
) {
  const logoDataUrl = logoUrl ? await fetchLogoDataUrl(logoUrl) : undefined;
  const pdf = createPayslipPdf(companyName, period, payslip, logoDataUrl);
  const safeName = payslip.fullName.replace(/[^\w.-]+/g, "_");
  pdf.save(`payslip_${period}_${safeName}.pdf`);
}
