import 'package:arcurate_mobile/timesheet_calendar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  test('builds Monday-first weeks', () {
    final cells = monthGridDays(DateTime(2026, 5));
    expect(cells.length % 7, 0);
    expect(cells.take(4).every((c) => c == null), isTrue);
    expect(cells[4], DateTime(2026, 5, 1));
    expect(cells.whereType<DateTime>().length, 31);
  });

  testWidgets('marks submitted days and reports taps', (tester) async {
    DateTime? tapped;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TimesheetCalendar(
            submittedDays: const {'2026-05-04'},
            selected: DateTime(2026, 5, 10),
            onSelect: (day) => tapped = day,
          ),
        ),
      ),
    );
    expect(find.text('May 2026 · 1 submitted'), findsOneWidget);
    final box = tester.widget<Container>(
      find.byKey(const ValueKey('day-2026-05-04')),
    );
    expect((box.decoration as BoxDecoration).color, isNotNull);
    final other = tester.widget<Container>(
      find.byKey(const ValueKey('day-2026-05-05')),
    );
    expect((other.decoration as BoxDecoration).color, isNull);
    await tester.tap(find.byKey(const ValueKey('day-2026-05-05')));
    expect(tapped, DateTime(2026, 5, 5));
  });
}
