import 'package:flutter/services.dart' show rootBundle;
import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import 'employee_portal.dart';

final _moneyFormatter = NumberFormat('#,##0.00', 'en_US');

Future<pw.Font>? _regularFont;
Future<pw.Font>? _boldFont;

// Embedded TTF fonts avoid the non-Unicode Helvetica default in the pdf package.
Future<pw.ThemeData> _payslipTheme() async {
  _regularFont ??= _loadFont('assets/fonts/Roboto-Regular.ttf');
  _boldFont ??= _loadFont('assets/fonts/Roboto-Bold.ttf');
  return pw.ThemeData.withFont(
    base: await _regularFont!,
    bold: await _boldFont!,
  );
}

Future<pw.Font> _loadFont(String assetPath) async =>
    pw.Font.ttf(await rootBundle.load(assetPath));

Future<pw.Document> createPayslipPdf(
  String companyName,
  EmployeePayslip payslip, {
  Map<String, int>? yearToDate,
}) async {
  final document = pw.Document(theme: await _payslipTheme());
  final earnings = payslip.lines.where((line) => line.kind == 'earning');
  final deductions = payslip.lines.where((line) => line.kind == 'deduction');
  final ytd = yearToDate ?? const <String, int>{};

  document.addPage(
    pw.Page(
      pageFormat: PdfPageFormat.a4.landscape,
      margin: const pw.EdgeInsets.all(24),
      build: (context) => pw.Column(
        crossAxisAlignment: pw.CrossAxisAlignment.stretch,
        children: [
          pw.Container(
            decoration: pw.BoxDecoration(border: pw.Border.all()),
            padding: const pw.EdgeInsets.symmetric(horizontal: 8, vertical: 6),
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Text(
                  payslip.fullName,
                  style: pw.TextStyle(
                    fontSize: 11,
                    fontWeight: pw.FontWeight.bold,
                  ),
                ),
                pw.Text(
                  companyName.isEmpty ? 'Payslip' : companyName,
                  style: pw.TextStyle(
                    fontSize: 9,
                    fontWeight: pw.FontWeight.bold,
                  ),
                ),
                pw.Text(
                  'Calc Date: ${_formatPeriodRange(payslip.period)}',
                  style: const pw.TextStyle(fontSize: 8),
                ),
              ],
            ),
          ),
          pw.Table(
            border: pw.TableBorder.all(),
            columnWidths: const {
              0: pw.FlexColumnWidth(1),
              1: pw.FlexColumnWidth(1),
              2: pw.FlexColumnWidth(1),
              3: pw.FlexColumnWidth(1),
              4: pw.FlexColumnWidth(1),
              5: pw.FlexColumnWidth(1),
            },
            children: [
              pw.TableRow(
                children: [
                  _infoCell('Employee No', payslip.employeeId),
                  _infoCell('Date of Birth', _formatDate(payslip.dateOfBirth)),
                  _infoCell('Identity No', payslip.idNumber),
                  _infoCell('Tax No', payslip.taxNumber),
                  _infoCell('Paypoint', payslip.paypoint),
                  _infoCell('Start Date', _formatDate(payslip.startDate)),
                ],
              ),
            ],
          ),
          pw.Table(
            border: pw.TableBorder.all(),
            columnWidths: const {
              0: pw.FlexColumnWidth(1.3),
              1: pw.FlexColumnWidth(1),
              2: pw.FlexColumnWidth(1.3),
              3: pw.FlexColumnWidth(1.3),
            },
            children: [
              pw.TableRow(
                children: [
                  _infoCell(
                    'Basic Run - Rate of Pay',
                    _formatMoney(payslip.basicCents),
                  ),
                  _infoCell('Grade', payslip.grade),
                  _infoCell('Cost Centre', payslip.costCentre),
                  _infoCell('Occupation', payslip.jobTitle),
                ],
              ),
            ],
          ),
          if (payslip.ratesVersion.toUpperCase().contains('EXAMPLE') ||
              payslip.ratesVersion.toUpperCase().contains('ESTIMATE'))
            pw.Padding(
              padding: const pw.EdgeInsets.only(top: 5),
              child: pw.Text(
                payslip.ratesVersion.toUpperCase().contains('EXAMPLE')
                    ? 'EXAMPLE RATES - not a valid payslip'
                    : 'PAYROLL ESTIMATE - verify before real pay',
                style: pw.TextStyle(
                  fontSize: 8,
                  fontWeight: pw.FontWeight.bold,
                  color: PdfColors.red,
                ),
              ),
            ),
          pw.SizedBox(height: 8),
          pw.Expanded(
            child: pw.Row(
              crossAxisAlignment: pw.CrossAxisAlignment.stretch,
              children: [
                pw.Expanded(
                  child: _section('Earnings', [
                    _PdfRow('Normal Pay', _formatMoney(payslip.basicCents)),
                    for (final line in earnings)
                      _PdfRow(
                        '${line.name}${line.taxable ? '' : ' (not taxable)'}',
                        _formatMoney(line.amountCents),
                      ),
                    _PdfRow(
                      'Gross pay',
                      _formatMoney(payslip.grossCents),
                      bold: true,
                    ),
                  ]),
                ),
                pw.SizedBox(width: 4),
                pw.Expanded(
                  child: _section('Deductions', [
                    _PdfRow('PAYE', _formatMoney(payslip.payeCents)),
                    _PdfRow(
                      'Provident fund (employee)',
                      _formatMoney(payslip.employeeContributionCents),
                    ),
                    for (final line in deductions)
                      _PdfRow(line.name, _formatMoney(line.amountCents)),
                    _PdfRow(
                      'Net pay',
                      _formatMoney(payslip.netCents),
                      bold: true,
                    ),
                  ]),
                ),
                pw.SizedBox(width: 4),
                pw.Expanded(
                  child: _section('YTD Totals', [
                    _PdfRow(
                      'Gross salary',
                      _formatOptionalMoney(ytd['grossCents']),
                    ),
                    _PdfRow(
                      'Employee provident fund',
                      _formatOptionalMoney(ytd['employeeContributionCents']),
                    ),
                    _PdfRow(
                      'Employer provident fund',
                      _formatOptionalMoney(ytd['employerContributionCents']),
                    ),
                    _PdfRow(
                      'Other deductions',
                      _formatOptionalMoney(ytd['otherDeductionsCents']),
                    ),
                    _PdfRow('Tax', _formatOptionalMoney(ytd['payeCents'])),
                    _PdfRow(
                      'Employer provident fund contribution (not deducted from pay)',
                      _formatMoney(payslip.employerContributionCents),
                    ),
                  ]),
                ),
              ],
            ),
          ),
          pw.SizedBox(height: 5),
          pw.Row(
            children: [
              pw.Expanded(
                child: _totalCell(
                  'Total Earnings',
                  _formatMoney(payslip.grossCents),
                ),
              ),
              pw.SizedBox(width: 4),
              pw.Expanded(
                child: _totalCell(
                  'Total Deductions',
                  _formatMoney(payslip.grossCents - payslip.netCents),
                ),
              ),
              pw.SizedBox(width: 4),
              pw.Expanded(
                child: _totalCell('Nett Pay', _formatMoney(payslip.netCents)),
              ),
            ],
          ),
        ],
      ),
    ),
  );
  return document;
}

pw.Widget _infoCell(String label, String? value) => pw.Padding(
  padding: const pw.EdgeInsets.symmetric(horizontal: 5, vertical: 4),
  child: pw.Column(
    crossAxisAlignment: pw.CrossAxisAlignment.center,
    children: [
      pw.Text(label.toUpperCase(), style: const pw.TextStyle(fontSize: 7)),
      pw.SizedBox(height: 4),
      pw.Text(
        value == null || value.isEmpty ? '-' : value,
        style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold),
        maxLines: 1,
      ),
    ],
  ),
);

pw.Widget _section(String title, List<_PdfRow> rows) => pw.Container(
  decoration: pw.BoxDecoration(border: pw.Border.all()),
  child: pw.Column(
    crossAxisAlignment: pw.CrossAxisAlignment.stretch,
    children: [
      pw.Container(
        color: PdfColors.grey300,
        padding: const pw.EdgeInsets.symmetric(horizontal: 5, vertical: 4),
        child: pw.Text(
          title,
          style: pw.TextStyle(fontSize: 9, fontWeight: pw.FontWeight.bold),
        ),
      ),
      for (final row in rows)
        pw.Container(
          decoration: const pw.BoxDecoration(
            border: pw.Border(bottom: pw.BorderSide(color: PdfColors.grey600)),
          ),
          padding: const pw.EdgeInsets.symmetric(horizontal: 5, vertical: 4),
          child: pw.Row(
            children: [
              pw.Expanded(
                child: pw.Text(
                  row.label,
                  style: pw.TextStyle(
                    fontSize: 8,
                    fontWeight: row.bold
                        ? pw.FontWeight.bold
                        : pw.FontWeight.normal,
                  ),
                ),
              ),
              pw.SizedBox(width: 6),
              pw.Text(
                row.value,
                style: pw.TextStyle(
                  fontSize: 8,
                  fontWeight: row.bold
                      ? pw.FontWeight.bold
                      : pw.FontWeight.normal,
                ),
              ),
            ],
          ),
        ),
    ],
  ),
);

pw.Widget _totalCell(String label, String value) => pw.Container(
  decoration: pw.BoxDecoration(border: pw.Border.all()),
  padding: const pw.EdgeInsets.symmetric(horizontal: 6, vertical: 5),
  child: pw.Row(
    mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
    children: [
      pw.Text(
        label,
        style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold),
      ),
      pw.Text(
        value,
        style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold),
      ),
    ],
  ),
);

class _PdfRow {
  const _PdfRow(this.label, this.value, {this.bold = false});

  final String label;
  final String value;
  final bool bold;
}

String _formatOptionalMoney(int? cents) =>
    cents == null ? 'Not available' : _formatMoney(cents);

String _formatMoney(int cents) => 'E ${_moneyFormatter.format(cents / 100)}';

String _formatPeriodRange(String period) {
  final year = int.parse(period.substring(0, 4));
  final month = int.parse(period.substring(5, 7));
  final lastDay = DateTime(year, month + 1, 0).day;
  return '$month/1/$year to $month/$lastDay/$year';
}

String _formatDate(String? value) {
  if (value == null || value.isEmpty) return '-';
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value);
  if (match == null) return value;
  return '${int.parse(match.group(2)!)}'
      '/${int.parse(match.group(3)!)}'
      '/${match.group(1)}';
}
