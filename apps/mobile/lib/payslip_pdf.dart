import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import 'employee_portal.dart';

final _payslipPeriodFormatter = DateFormat('MMMM yyyy');
final _moneyFormatter = NumberFormat('#,##0.00', 'en_US');

pw.Document createPayslipPdf(String companyName, EmployeePayslip payslip) {
  final document = pw.Document();
  final period = _payslipPeriodFormatter.format(
    DateTime(
      int.parse(payslip.period.substring(0, 4)),
      int.parse(payslip.period.substring(5, 7)),
    ),
  );
  final earnings = payslip.lines.where((line) => line.kind == 'earning');
  final deductions = payslip.lines.where((line) => line.kind == 'deduction');

  document.addPage(
    pw.Page(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(36),
      build: (context) => pw.Column(
        crossAxisAlignment: pw.CrossAxisAlignment.start,
        children: [
      pw.Container(
        decoration: pw.BoxDecoration(border: pw.Border.all()),
        padding: const pw.EdgeInsets.all(12),
        child: pw.Row(
          mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
          children: [
            pw.Container(
              width: 120,
              height: 50,
              alignment: pw.Alignment.center,
              decoration: pw.BoxDecoration(
                border: pw.Border.all(color: PdfColors.grey400),
              ),
              child: pw.Text(
                'COMPANY LOGO',
                style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey600),
              ),
            ),
            pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.end,
              children: [
                pw.Text(
                  companyName.isEmpty ? 'Payslip' : companyName,
                  style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold),
                ),
                pw.SizedBox(height: 6),
                pw.Text('Payslip for $period'),
              ],
            ),
          ],
        ),
      ),
      pw.SizedBox(height: 12),
      pw.Table(
        border: pw.TableBorder.all(),
        columnWidths: const {
          0: pw.FlexColumnWidth(2),
          1: pw.FlexColumnWidth(3),
        },
        children: [
          pw.TableRow(children: [
            pw.Padding(padding: const pw.EdgeInsets.all(6), child: pw.Text('Employee')),
            pw.Padding(padding: const pw.EdgeInsets.all(6), child: pw.Text(payslip.fullName)),
          ]),
          pw.TableRow(children: [
            pw.Padding(padding: const pw.EdgeInsets.all(6), child: pw.Text('Job title')),
            pw.Padding(padding: const pw.EdgeInsets.all(6), child: pw.Text(payslip.jobTitle)),
          ]),
        ],
      ),
          if (payslip.ratesVersion.toUpperCase().contains('EXAMPLE')) ...[
            pw.SizedBox(height: 14),
            pw.Text(
              'EXAMPLE RATES - not a valid payslip',
              style: pw.TextStyle(
                fontWeight: pw.FontWeight.bold,
                color: PdfColors.red,
              ),
            ),
          ],
          pw.SizedBox(height: 22),
          _sectionTitle('Earnings'),
          _row('Basic salary', _formatMoney(payslip.basicCents)),
          for (final line in earnings)
            _row(
              '${line.name}${line.taxable ? '' : ' (not taxable)'}',
              _formatMoney(line.amountCents),
            ),
          _row('Gross pay', _formatMoney(payslip.grossCents), bold: true),
          pw.SizedBox(height: 16),
          _sectionTitle('Deductions'),
          _row('PAYE', _formatMoney(payslip.payeCents)),
          _row(
            'Provident fund (employee)',
            _formatMoney(payslip.employeeContributionCents),
          ),
          for (final line in deductions)
            _row(line.name, _formatMoney(line.amountCents)),
          _row('Net pay', _formatMoney(payslip.netCents), bold: true),
          pw.SizedBox(height: 16),
          _row(
            'Employer provident fund contribution (not deducted from pay)',
            _formatMoney(payslip.employerContributionCents),
          ),
        ],
      ),
    ),
  );
  return document;
}

pw.Widget _sectionTitle(String title) => pw.Padding(
  padding: const pw.EdgeInsets.only(top: 10),
  child: pw.Container(
    width: double.infinity,
    decoration: const pw.BoxDecoration(
      color: PdfColors.grey300,
      border: pw.Border(top: pw.BorderSide(), left: pw.BorderSide(), right: pw.BorderSide()),
    ),
    padding: const pw.EdgeInsets.all(6),
    child: pw.Text(
      title,
      style: pw.TextStyle(fontSize: 13, fontWeight: pw.FontWeight.bold),
    ),
  ),
);

pw.Widget _row(String label, String value, {bool bold = false}) {
  final style = pw.TextStyle(
    fontSize: 10,
    fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
  );
  return pw.Container(
    decoration: pw.BoxDecoration(
      border: pw.Border.all(color: PdfColors.grey700),
      color: bold ? PdfColors.grey200 : PdfColors.white,
    ),
    padding: const pw.EdgeInsets.symmetric(vertical: 6, horizontal: 6),
    child: pw.Row(
      crossAxisAlignment: pw.CrossAxisAlignment.start,
      children: [
        pw.Expanded(child: pw.Text(label, style: style)),
        pw.SizedBox(width: 16),
        pw.Text(value, style: style),
      ],
    ),
  );
}

String _formatMoney(int cents) => 'E ${_moneyFormatter.format(cents / 100)}';
