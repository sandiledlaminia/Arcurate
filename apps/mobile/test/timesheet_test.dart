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
}
