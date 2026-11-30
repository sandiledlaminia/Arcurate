import 'package:arcurate_mobile/attendance.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('accepts only HTTPS origins without paths or credentials', () {
    expect(parseAttendanceOrigin('https://attendance.example'), isNotNull);
    for (final origin in [
      '',
      'http://attendance.example',
      'https://user@attendance.example',
      'https://attendance.example/path',
    ]) {
      expect(parseAttendanceOrigin(origin), isNull);
    }
  });

  test('accepts only configured HTTPS attendance links', () {
    const origin = 'https://attendance.example';
    final link = AttendanceTap.fromUri(
      Uri.parse('https://attendance.example/attend?tenant=company&tag=door'),
      configuredOrigin: origin,
    );
    expect(link?.tenantId, 'company');
    expect(link?.tagId, 'door');
    expect(link?.requestId, hasLength(32));
    expect(
      AttendanceTap.fromUri(
        Uri.parse('https://evil.example/attend?tenant=company&tag=door'),
        configuredOrigin: origin,
      ),
      isNull,
    );
    expect(
      AttendanceTap.fromUri(
        Uri.parse(
          'https://attendance.example/attend?tenant=company&tag=../door',
        ),
        configuredOrigin: origin,
      ),
      isNull,
    );
    expect(
      AttendanceTap.fromUri(
        Uri.parse('http://attendance.example/attend?tenant=company&tag=door'),
        configuredOrigin: origin,
      ),
      isNull,
    );
  });
}
