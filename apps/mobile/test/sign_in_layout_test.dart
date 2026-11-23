import 'package:arcurate_mobile/main.dart';
import 'package:arcurate_mobile/widgets/app_fields.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('sign-in form is centered and scrolls on a short screen', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(400, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(home: SignInPage(onToggleTheme: () {})),
    );

    final form = tester.getRect(find.byType(Form));
    final logo = tester.getRect(find.text('arcurate'));
    final slogan = tester.getRect(
      find.text(
        'For seamless, spot on & accurate Operations for your business.',
      ),
    );
    expect(form.center.dx, closeTo(200, 1));
    expect(logo.bottom, lessThan(slogan.top));
    expect(slogan.bottom, lessThan(form.top));
    expect((logo.top + form.bottom) / 2, closeTo(400, 30));

    final emailField = find.descendant(
      of: find.widgetWithText(AppTextField, 'EMAIL'),
      matching: find.byType(TextFormField),
    );
    await tester.tap(emailField);
    await tester.enterText(emailField, 'test@example.com');
    expect(find.text('test@example.com'), findsOneWidget);

    tester.view.physicalSize = const Size(320, 420);
    await tester.pump();
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Log in'));
  });
}
