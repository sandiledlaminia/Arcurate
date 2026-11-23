import 'package:arcurate_mobile/widgets/portal_app_bar.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  for (final brightness in Brightness.values) {
    testWidgets(
      'app bar shows only the logo and working actions in $brightness',
      (tester) async {
        tester.view.physicalSize = const Size(320, 640);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        var notifications = 0;
        var toggles = 0;
        var profiles = 0;
        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(brightness: brightness),
            home: Scaffold(
              appBar: PortalAppBar(
                notification: IconButton(
                  tooltip: 'Notifications',
                  onPressed: () => notifications++,
                  icon: const Badge(child: Icon(LucideIcons.bell)),
                ),
                onToggleTheme: () => toggles++,
                onOpenProfile: () => profiles++,
              ),
            ),
          ),
        );

        expect(tester.takeException(), isNull);
        expect(find.text('arcurate'), findsOneWidget);
        expect(
          find.descendant(of: find.byType(AppBar), matching: find.byType(Text)),
          findsOneWidget,
        );
        expect(find.byTooltip('Log out'), findsNothing);
        expect(find.byIcon(LucideIcons.user), findsOneWidget);
        for (final label in ['Notifications', 'Toggle theme', 'Profile']) {
          await tester.tap(find.byTooltip(label));
        }
        expect(notifications, 1);
        expect(toggles, 1);
        expect(profiles, 1);
        expect(find.byType(Badge), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
