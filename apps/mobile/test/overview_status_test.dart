import 'package:arcurate_mobile/overview_status.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('upcomingDaySummary', () {
    final today = DateTime(2026, 12, 30, 15);

    test(
      'ignores past days and chooses the nearest upcoming day across years',
      () {
        final days = [
          UpcomingDay(
            label: 'Holiday',
            start: DateTime(2027, 1, 2),
            end: DateTime(2027, 1, 2),
          ),
          UpcomingDay(
            label: 'Old leave',
            start: DateTime(2026, 12, 1),
            end: DateTime(2026, 12, 2),
          ),
          UpcomingDay(
            label: 'Sick leave',
            start: DateTime(2026, 12, 31),
            end: DateTime(2027, 1, 1),
          ),
        ];
        expect(upcomingDaySummary(days, today), 'Sick leave in 1 day');
        expect(upcomingDaySummary([days.first], today), 'Holiday in 3 days');
      },
    );

    test('reports an ongoing event as today', () {
      final days = [
        UpcomingDay(
          label: 'Annual leave',
          start: DateTime(2026, 12, 29),
          end: DateTime(2026, 12, 31),
        ),
      ];
      expect(upcomingDaySummary(days, today), 'Annual leave today');
      expect(upcomingDaySummary([], today), 'No upcoming leave or holidays');
    });
  });

  test('payslip status checks the current month, not an older payslip', () {
    final now = DateTime(2026, 1, 12);
    expect(currentPayslipSummary(['2025-12'], now), 'Not yet available');
    expect(currentPayslipSummary(['2025-12', '2026-01'], now), 'Ready to view');
  });
}
