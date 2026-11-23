import 'dart:ui' as ui;

import 'package:arcurate_mobile/widgets/particle_background.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  test('particles are pushed away by nearby pointers but not distant ones', () {
    final point = const Offset(50, 0);
    final close = particleRepulsion(point, Offset.zero);
    final farther = particleRepulsion(point, const Offset(-50, 0));
    expect(close.dx, greaterThan(0));
    expect(close.dy, 0);
    expect(close.distance, greaterThan(farther.distance));
    expect(particleRepulsion(point, const Offset(-150, 0)), Offset.zero);
    expect(particleRepulsion(point, null), Offset.zero);
  });

  testWidgets('reduced motion keeps the particle background still', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(disableAnimations: true),
          child: ParticleBackground(child: SizedBox.expand()),
        ),
      ),
    );
    expect(tester.binding.transientCallbackCount, 0);
    await tester.tapAt(const Offset(100, 100));
    await tester.pump();
    expect(tester.binding.transientCallbackCount, 0);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'touch moves the active particle area without blocking the child',
    (tester) async {
      tester.view.physicalSize = const Size(600, 400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        const MaterialApp(home: ParticleBackground(child: SizedBox.expand())),
      );
      final boundary = tester.renderObject<RenderRepaintBoundary>(
        find
            .descendant(
              of: find.byType(ParticleBackground),
              matching: find.byType(RepaintBoundary),
            )
            .first,
      );

      Future<List<int>> measure() async {
        final bytes = (await tester.runAsync(() async {
          final image = await boundary.toImage();
          try {
            return await image.toByteData(format: ui.ImageByteFormat.rawRgba);
          } finally {
            image.dispose();
          }
        }))!;
        int alphaAt(int centerX) {
          var total = 0;
          for (var y = 110; y < 230; y++) {
            for (var x = centerX - 60; x < centerX + 60; x++) {
              total += bytes.getUint8((y * 600 + x) * 4 + 3);
            }
          }
          return total;
        }

        return [alphaAt(120), alphaAt(480)];
      }

      final gesture = await tester.startGesture(const Offset(120, 170));
      for (var i = 0; i < 30; i++) {
        await tester.pump(const Duration(milliseconds: 16));
      }
      final first = await measure();
      await gesture.moveTo(const Offset(480, 170));
      for (var i = 0; i < 30; i++) {
        await tester.pump(const Duration(milliseconds: 16));
      }
      final second = await measure();
      expect(first[0], greaterThan(second[0]));
      expect(second[1], greaterThan(first[1]));
      await gesture.up();
    },
  );
}
