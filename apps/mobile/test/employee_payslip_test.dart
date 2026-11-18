import 'package:arcurate_mobile/employee_portal.dart';
import 'package:arcurate_mobile/payslip_pdf.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('parses finalized payslip data in the web portal format', () {
    final payslip = EmployeePayslip.fromMap({
      'fullName': 'Sarah Employee',
      'jobTitle': 'Accounts Executive',
      'period': '2026-10',
      'basicCents': 425000,
      'grossCents': 425000,
      'netCents': 323000,
      'payeCents': 72000,
      'employeeContributionCents': 30000,
      'employerContributionCents': 30000,
      'ratesVersion': '2026-v1',
      'lines': [
        {
          'name': 'Travel allowance',
          'kind': 'earning',
          'taxable': false,
          'amountCents': 0,
        },
      ],
    });

    expect(payslip.fullName, 'Sarah Employee');
    expect(payslip.period, '2026-10');
    expect(payslip.netCents, 323000);
    expect(payslip.lines.single.taxable, isFalse);
  });

  test('rejects malformed payslip periods instead of showing invalid data', () {
    expect(
      () => EmployeePayslip.fromMap({
        'fullName': 'Sarah Employee',
        'jobTitle': 'Accounts Executive',
        'period': '2026-13',
        'grossCents': 425000,
        'netCents': 323000,
        'payeCents': 72000,
        'employeeContributionCents': 30000,
        'employerContributionCents': 30000,
        'ratesVersion': '2026-v1',
      }),
      throwsFormatException,
    );
  });

  test('creates a PDF document from a payslip', () async {
    final payslip = EmployeePayslip.fromMap({
      'fullName': 'Sarah Employee',
      'jobTitle': 'Accounts Executive',
      'period': '2026-10',
      'grossCents': 425000,
      'netCents': 323000,
      'payeCents': 72000,
      'employeeContributionCents': 30000,
      'employerContributionCents': 30000,
      'ratesVersion': '2026-v1',
    });
    final bytes = await createPayslipPdf('Acme Company', payslip).save();

    expect(String.fromCharCodes(bytes.take(4)), '%PDF');
  });
}
