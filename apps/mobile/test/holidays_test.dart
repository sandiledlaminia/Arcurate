import 'package:arcurate_mobile/holidays.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('validates holiday response dates and names', () {
    final values = parsePublicHolidays({
      'holidays': [
        {'date': '2026-01-01', 'name': 'New Year'},
      ],
    }, 2026);
    expect(values.single.name, 'New Year');
    expect(
      () => parsePublicHolidays({
        'holidays': [
          {'date': '2026-02-31', 'name': 'Invalid'},
        ],
      }, 2026),
      throwsFormatException,
    );
    expect(() => parsePublicHolidays({'holidays': []}, 2025), returnsNormally);
  });
}
