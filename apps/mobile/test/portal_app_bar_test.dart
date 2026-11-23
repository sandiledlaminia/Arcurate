import 'package:arcurate_mobile/widgets/portal_app_bar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  for (final brightness in Brightness.values) {
    testWidgets('header actions fit and work in $brightness', (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      var notifications = 0;
      var toggles = 0;
      var logouts = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(brightness: brightness),
          home: Scaffold(
            appBar: PortalAppBar(
              title: 'Leave requests',
              companyName: 'A very long company name',
              notification: IconButton(
                tooltip: 'Notifications',
                onPressed: () => notifications++,
                icon: const Badge(child: Icon(LucideIcons.bell)),
              ),
              avatar: const CircleAvatar(radius: 18),
              onToggleTheme: () => toggles++,
              onLogout: () => logouts++,
            ),
          ),
        ),
      );

      expect(tester.takeException(), isNull);
      final buttonContext = tester.element(find.byType(IconButton).first);
      final scheme = Theme.of(buttonContext).colorScheme;
      final style = IconButtonTheme.of(buttonContext).style!;
      final shape = style.shape!.resolve(<WidgetState>{});
      expect(shape, isA<RoundedRectangleBorder>());
      expect((shape! as RoundedRectangleBorder).side.color, scheme.outline);
      expect(style.backgroundColor!.resolve(<WidgetState>{}), scheme.surface);
      expect(style.iconSize!.resolve(<WidgetState>{}), 16);
      for (final label in ['Notifications', 'Toggle theme', 'Log out']) {
        final button = find.byTooltip(label);
        expect(tester.getSize(button), const Size(32, 32));
        await tester.tapAt(tester.getCenter(button) + const Offset(20, 0));
      }
      expect(notifications, 1);
      expect(toggles, 1);
      expect(logouts, 1);
      expect(find.byType(Badge), findsOneWidget);
      expect(find.text('Leave requests'), findsOneWidget);
      expect(find.text('A very long company name'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
