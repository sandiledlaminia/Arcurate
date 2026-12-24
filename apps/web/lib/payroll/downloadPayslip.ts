import { formatMoney as formatCurrency } from "@/domain/money/money";

type PayslipLine = {
  name: string;
  kind: "earning" | "deduction";
  taxable: boolean;
  amountMinor: number;
};

export type PayslipPdfData = {
  currency: string;
  fullName: string;
  jobTitle: string;
  employeeId?: string;
  idNumber?: string | null;
  dateOfBirth?: string | null;
  taxNumber?: string | null;
  paypoint?: string | null;
  startDate?: string | null;
  grade?: string | null;
  costCentre?: string | null;
  basicMinor?: number;
  lines?: PayslipLine[];
  grossMinor: number;
  payeMinor: number;
  employeeContributionMinor: number;
  employerContributionMinor: number;
  netMinor: number;
  ratesLabel: string;
  yearToDate?: {
    grossMinor: number;
    employeeContributionMinor: number;
    employerContributionMinor: number;
    otherDeductionsMinor: number;
    payeMinor: number;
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
        grossMinor: totals.grossMinor + payslip.grossMinor,
        employeeContributionMinor:
          totals.employeeContributionMinor +
          payslip.employeeContributionMinor,
        employerContributionMinor:
          totals.employerContributionMinor +
          payslip.employerContributionMinor,
        otherDeductionsMinor:
          totals.otherDeductionsMinor +
          (payslip.lines ?? [])
            .filter((line) => line.kind === "deduction")
            .reduce((sum, line) => sum + line.amountMinor, 0),
        payeMinor: totals.payeMinor + payslip.payeMinor,
      }),
      {
        grossMinor: 0,
        employeeContributionMinor: 0,
        employerContributionMinor: 0,
        otherDeductionsMinor: 0,
        payeMinor: 0,
      }
    );
}

function formatPeriodRange(period: string) {
  const [year, month] = period.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return `${month}/1/${year} to ${month}/${lastDay}/${year}`;
}

function formatOptionalDate(value?: string | null) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match
    ? `${Number(match[2])}/${Number(match[3])}/${match[1]}`
    : value;
}

const LOGO_BOX = { width: 24, height: 5 }; // millimetres on the page
const LOGO_PIXELS = { width: 960, height: 200 }; // sharp in print, and small to store

type Size = { width: number; height: number };

// The largest size that fits in the box without stretching the picture.
export function fitInside(picture: Size, box: Size): Size {
  const scale = Math.min(box.width / picture.width, box.height / picture.height);
  return { width: picture.width * scale, height: picture.height * scale };
}

// The PDF library is large, so it only loads when someone makes a PDF.
export async function createPayslipPdf(
  companyName: string,
  period: string,
  payslip: PayslipPdfData,
  logoDataUrl?: string
) {
  const { jsPDF } = await import("jspdf");
  const formatMoney = (minor: number) => formatCurrency(minor, payslip.currency);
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
      const size = fitInside(pdf.getImageProperties(logoDataUrl), LOGO_BOX);
      pdf.addImage(logoDataUrl, "PNG", margin + 3, y + 6, size.width, size.height, undefined, "FAST"); // FAST compresses it
    } catch {
      // A missing or unsupported image should not prevent the payslip PDF.
    }
  }
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text(companyName || "Payslip", pageWidth / 2, y + 5, { align: "center" });
  y += 12;

  const employeeCells = [
    // The start of the ID. The whole ID does not fit in the box.
    ["Employee No", (payslip.employeeId ?? "").slice(0, 8)],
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
    ["Basic Run - Rate of Pay", formatMoney(payslip.basicMinor ?? payslip.grossMinor)],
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

  const isTraining = payslip.ratesLabel.includes("TRAINING");
  if (isTraining || payslip.ratesLabel.includes("EXAMPLE") || payslip.ratesLabel.includes("ESTIMATE")) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(isTraining ? 12 : 8);
    pdf.text(
      isTraining
        ? "TRAINING ONLY - made-up data, not a real payslip"
        : payslip.ratesLabel.includes("EXAMPLE")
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
    { label: "Normal Pay", value: formatMoney(payslip.basicMinor ?? payslip.grossMinor) },
    ...earningLines.map((line) => ({
      label:
      `${line.name}${line.taxable ? "" : " (not taxable)"}`,
      value: formatMoney(line.amountMinor),
    })),
    { label: "Gross pay", value: formatMoney(payslip.grossMinor), bold: true },
  ];
  // Keep the existing deduction labels and amounts intact.
  const deductions = [
    { label: "PAYE", value: formatMoney(payslip.payeMinor) },
    {
      label: "Provident fund (employee)",
      value: formatMoney(payslip.employeeContributionMinor),
    },
    ...deductionLines.map((line) => ({
      label: line.name,
      value: formatMoney(line.amountMinor),
    })),
    { label: "Net pay", value: formatMoney(payslip.netMinor), bold: true },
  ];
  const ytd = payslip.yearToDate
    ? [
        { label: "Gross salary", value: formatMoney(payslip.yearToDate.grossMinor) },
        {
          label: "Employee provident fund",
          value: formatMoney(payslip.yearToDate.employeeContributionMinor),
        },
        {
          label: "Employer provident fund",
          value: formatMoney(payslip.yearToDate.employerContributionMinor),
        },
        {
          label: "Other deductions",
          value: formatMoney(payslip.yearToDate.otherDeductionsMinor),
        },
        { label: "Tax", value: formatMoney(payslip.yearToDate.payeMinor) },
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
    ["Total Earnings", formatMoney(payslip.grossMinor)],
    ["Total Deductions", formatMoney(payslip.grossMinor - payslip.netMinor)],
    ["Net Pay", formatMoney(payslip.netMinor)],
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
    // The page already showed this logo. A stored copy from an <img> has no
    // permission for scripts to read it, so ask for a new one.
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return undefined;
    // A PDF stores every pixel, so a large logo made a file of many megabytes.
    // Redrawing it small also turns WebP, which PDFs cannot hold, into PNG.
    const picture = await createImageBitmap(await response.blob());
    const fitted = fitInside(picture, LOGO_PIXELS);
    const size = fitted.width < picture.width ? fitted : picture; // never enlarge
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(size.width));
    canvas.height = Math.max(1, Math.round(size.height));
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.fillStyle = "#fff"; // the colour of the page, behind a see-through logo
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    return canvas.toDataURL("image/png");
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
  const pdf = await createPayslipPdf(companyName, period, payslip, logoDataUrl);
  const safeName = payslip.fullName.replace(/[^\w.-]+/g, "_");
  pdf.save(`payslip_${period}_${safeName}.pdf`);
}
