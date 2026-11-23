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
  employeeId?: string;
  idNumber?: string;
  dateOfBirth?: string;
  taxNumber?: string;
  paypoint?: string;
  startDate?: string;
  grade?: string;
  costCentre?: string;
  basicCents?: number;
  lines?: PayslipLine[];
  grossCents: number;
  payeCents: number;
  employeeContributionCents: number;
  employerContributionCents: number;
  netCents: number;
  ratesVersion: string;
  yearToDate?: {
    grossCents: number;
    employeeContributionCents: number;
    employerContributionCents: number;
    otherDeductionsCents: number;
    payeCents: number;
  };
};

export function calculateYearToDateTotals(
  payslips: Array<PayslipPdfData & { period: string }>,
  period: string
): NonNullable<PayslipPdfData["yearToDate"]> {
  const year = period.slice(0, 4);
  return payslips
    .filter((payslip) => payslip.period.startsWith(`${year}-`) && payslip.period <= period)
    .reduce(
      (totals, payslip) => ({
        grossCents: totals.grossCents + payslip.grossCents,
        employeeContributionCents:
          totals.employeeContributionCents +
          payslip.employeeContributionCents,
        employerContributionCents:
          totals.employerContributionCents +
          payslip.employerContributionCents,
        otherDeductionsCents:
          totals.otherDeductionsCents +
          (payslip.lines ?? [])
            .filter((line) => line.kind === "deduction")
            .reduce((sum, line) => sum + line.amountCents, 0),
        payeCents: totals.payeCents + payslip.payeCents,
      }),
      {
        grossCents: 0,
        employeeContributionCents: 0,
        employerContributionCents: 0,
        otherDeductionsCents: 0,
        payeCents: 0,
      }
    );
}

function formatMoney(cents: number) {
  return `E ${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPeriodRange(period: string) {
  const [year, month] = period.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return `${month}/1/${year} to ${month}/${lastDay}/${year}`;
}

function formatOptionalDate(value?: string) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match
    ? `${Number(match[2])}/${Number(match[3])}/${match[1]}`
    : value;
}

export function createPayslipPdf(
  companyName: string,
  period: string,
  payslip: PayslipPdfData,
  logoDataUrl?: string
) {
  const pdf = new jsPDF({ orientation: "landscape" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const contentWidth = pageWidth - 2 * margin;
  let y = 8;

  const drawCell = (
    x: number,
    top: number,
    width: number,
    height: number,
    label: string,
    value: string,
    centered = true
  ) => {
    pdf.setDrawColor(70);
    pdf.rect(x, top, width, height);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(label.toUpperCase(), x + 2, top + 5);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    const textX = centered ? x + width / 2 : x + 2;
    pdf.text(value || "-", textX, top + height - 3, {
      align: centered ? "center" : "left",
      maxWidth: width - 4,
    });
  };

  const drawSectionHeading = (title: string, x: number, top: number, width: number) => {
    pdf.setFillColor(220, 226, 232);
    pdf.rect(x, top, width, 7, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text(title.toUpperCase(), x + 2, top + 5);
  };

  const drawRows = (
    rows: Array<{ label: string; value: string; bold?: boolean }>,
    x: number,
    top: number,
    width: number,
    rowHeight: number
  ) => {
    rows.forEach((row, index) => {
      const rowY = top + index * rowHeight;
      pdf.setDrawColor(120);
      pdf.rect(x, rowY, width, rowHeight);
      pdf.setFont("helvetica", row.bold ? "bold" : "normal");
      pdf.setFontSize(8);
      pdf.text(row.label, x + 2, rowY + 4.8, { maxWidth: width - 34 });
      pdf.text(row.value, x + width - 2, rowY + 4.8, { align: "right" });
    });
  };

  pdf.setDrawColor(40);
  pdf.rect(margin, y, contentWidth, 12);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text(payslip.fullName, margin + 3, y + 5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`Calc Date: ${formatPeriodRange(period)}`, pageWidth - margin - 3, y + 5, {
    align: "right",
  });
  if (logoDataUrl) {
    try {
      const format = logoDataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
      pdf.addImage(logoDataUrl, format, margin + 3, y + 6, 12, 4);
    } catch {
      // A missing or unsupported image should not prevent the payslip PDF.
    }
  }
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text(companyName || "Payslip", pageWidth / 2, y + 5, { align: "center" });
  y += 12;

  const employeeCells = [
    ["Employee No", payslip.employeeId ?? ""],
    ["Date of Birth", formatOptionalDate(payslip.dateOfBirth)],
    ["Identity No", payslip.idNumber ?? ""],
    ["Tax No", payslip.taxNumber ?? ""],
    ["Paypoint", payslip.paypoint ?? ""],
    ["Start Date", formatOptionalDate(payslip.startDate)],
  ];
  const employeeCellWidth = contentWidth / employeeCells.length;
  employeeCells.forEach(([label, value], index) =>
    drawCell(
      margin + index * employeeCellWidth,
      y,
      employeeCellWidth,
      18,
      label,
      value
    )
  );
  y += 18;

  const jobCells = [
    ["Basic Run - Rate of Pay", formatMoney(payslip.basicCents ?? payslip.grossCents)],
    ["Grade", payslip.grade ?? ""],
    ["Cost Centre", payslip.costCentre ?? ""],
    ["Occupation", payslip.jobTitle],
  ];
  const jobCellWidth = contentWidth / jobCells.length;
  jobCells.forEach(([label, value], index) =>
    drawCell(
      margin + index * jobCellWidth,
      y,
      jobCellWidth,
      16,
      label,
      value,
      index !== 3
    )
  );
  y += 18;

  if (payslip.ratesVersion.includes("EXAMPLE") || payslip.ratesVersion.includes("ESTIMATE")) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.text(
      payslip.ratesVersion.includes("EXAMPLE")
        ? "EXAMPLE RATES - not a valid payslip"
        : "PAYROLL ESTIMATE - verify before real pay",
      margin,
      y + 4
    );
    y += 6;
  }

  const earningLines = (payslip.lines ?? []).filter(
    (line) => line.kind === "earning"
  );
  const deductionLines = (payslip.lines ?? []).filter(
    (line) => line.kind === "deduction"
  );

  const columnGap = 2;
  const columnWidth = (contentWidth - 2 * columnGap) / 3;
  const earnings = [
    { label: "Normal Pay", value: formatMoney(payslip.basicCents ?? payslip.grossCents) },
    ...earningLines.map((line) => ({
      label:
      `${line.name}${line.taxable ? "" : " (not taxable)"}`,
      value: formatMoney(line.amountCents),
    })),
    { label: "Gross pay", value: formatMoney(payslip.grossCents), bold: true },
  ];
  // Keep the existing deduction labels and amounts intact.
  const deductions = [
    { label: "PAYE", value: formatMoney(payslip.payeCents) },
    {
      label: "Provident fund (employee)",
      value: formatMoney(payslip.employeeContributionCents),
    },
    ...deductionLines.map((line) => ({
      label: line.name,
      value: formatMoney(line.amountCents),
    })),
    { label: "Net pay", value: formatMoney(payslip.netCents), bold: true },
  ];
  const ytd = payslip.yearToDate
    ? [
        { label: "Gross salary", value: formatMoney(payslip.yearToDate.grossCents) },
        {
          label: "Employee provident fund",
          value: formatMoney(payslip.yearToDate.employeeContributionCents),
        },
        {
          label: "Employer provident fund",
          value: formatMoney(payslip.yearToDate.employerContributionCents),
        },
        {
          label: "Other deductions",
          value: formatMoney(payslip.yearToDate.otherDeductionsCents),
        },
        { label: "Tax", value: formatMoney(payslip.yearToDate.payeCents) },
      ]
    : [{ label: "Year-to-date totals", value: "Not available" }];

  const bodyTop = y;
  const bodyHeight = pageHeight - bodyTop - 22;
  const rowHeight = Math.min(
    8,
    (bodyHeight - 17) / Math.max(earnings.length, deductions.length, ytd.length)
  );
  const columns = [
    { title: "Earnings", rows: earnings },
    { title: "Deductions", rows: deductions },
    { title: "YTD Totals", rows: ytd },
  ];
  columns.forEach((column, index) => {
    const x = margin + index * (columnWidth + columnGap);
    drawSectionHeading(column.title, x, bodyTop, columnWidth);
    drawRows(column.rows, x, bodyTop + 7, columnWidth, rowHeight);
  });

  const totalY = bodyTop + 7 + rowHeight * Math.max(earnings.length, deductions.length, ytd.length);
  const totals = [
    ["Total Earnings", formatMoney(payslip.grossCents)],
    ["Total Deductions", formatMoney(payslip.grossCents - payslip.netCents)],
    ["Net Pay", formatMoney(payslip.netCents)],
  ];
  totals.forEach(([label, value], index) => {
    drawCell(
      margin + index * (columnWidth + columnGap),
      totalY,
      columnWidth,
      12,
      label,
      value,
      false
    );
  });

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
