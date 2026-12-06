import 'package:arcurate_mobile/timesheet.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('accepts fractional hours within the daily limit', () {
    expect(parseTimesheetHours('7.5'), 7.5);
    expect(parseTimesheetHours('0'), 0);
    expect(parseTimesheetHours('24'), 24);
  });

  test('rejects invalid or excessive hours', () {
    for (final value in ['', '-1', '24.01', '1.234', 'NaN', '1e1']) {
      expect(parseTimesheetHours(value), isNull);
    }
  });

  test('only prompts before noon Johannesburg time', () {
    expect(isMorning(DateTime.utc(2026, 1, 1, 9, 59)), isTrue);
    expect(isMorning(DateTime.utc(2026, 1, 1, 10)), isFalse);
  });

  test('derives timesheet hours from clock times', () {
    final start = DateTime(2026, 1, 1, 8);
    expect(clockedHours(start, DateTime(2026, 1, 1, 16, 30)), 8.5);
    expect(clockedHours(start, DateTime(2026, 1, 1, 7)), 0);
    expect(clockedHours(start, DateTime(2026, 1, 3)), 24);
  });
}
