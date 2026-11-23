import 'package:arcurate_mobile/widgets/app_fields.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('fields show an uppercase label above a square input', (
    tester,
  ) async {
    var picked = 0;
    String? leaveType = 'annual';
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              const AppTextField(label: 'Reason'),
              AppDropdownField<String>(
                label: 'Leave type',
                value: 'annual',
                items: const [
                  DropdownMenuItem(value: 'annual', child: Text('Annual')),
                  DropdownMenuItem(value: 'sick', child: Text('Sick')),
                ],
                onChanged: (value) => leaveType = value,
              ),
              AppPickerField(
                label: 'First day',
                value: null,
                placeholder: 'Choose date',
                onTap: () => picked++,
              ),
            ],
          ),
        ),
      ),
    );

    final label = tester.getTopLeft(find.text('REASON'));
    final input = tester.getTopLeft(find.byType(TextFormField));
    expect(label.dy, lessThan(input.dy));
    expect(find.text('LEAVE TYPE'), findsOneWidget);
    expect(find.text('FIRST DAY'), findsOneWidget);
    expect(find.text('Reason'), findsNothing);

    await tester.tap(find.text('Choose date'));
    expect(picked, 1);

    await tester.tap(find.text('Annual'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sick').last);
    await tester.pumpAndSettle();
    expect(leaveType, 'sick');
  });
}
