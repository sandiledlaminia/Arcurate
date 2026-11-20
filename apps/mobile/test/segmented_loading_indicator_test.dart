import 'package:arcurate_mobile/widgets/segmented_loading_indicator.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('fills ten gray squares sequentially and loops', (tester) async {
    const inactiveColor = Color(0xFF777777);
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(
          colorScheme: const ColorScheme.light(outline: inactiveColor),
        ),
        home: const Scaffold(body: SegmentedLoadingIndicator()),
      ),
    );

    List<Color?> segmentColors() => tester
        .widgetList<AnimatedContainer>(find.byType(AnimatedContainer))
        .map((segment) {
          final decoration = segment.decoration;
          return decoration is BoxDecoration ? decoration.color : null;
        })
        .toList();

    expect(segmentColors(), hasLength(10));
    expect(segmentColors(), everyElement(inactiveColor));

    await tester.pump(const Duration(milliseconds: 150));
    var colors = segmentColors();
    expect(colors.first, const Color(0xFF8B5CF6));
    expect(colors.skip(1), everyElement(inactiveColor));

    await tester.pump(const Duration(milliseconds: 1050));
    colors = segmentColors();
    expect(colors, everyElement(const Color(0xFF8B5CF6)));

    await tester.pump(const Duration(milliseconds: 150));
    expect(segmentColors(), everyElement(inactiveColor));
  });
}
