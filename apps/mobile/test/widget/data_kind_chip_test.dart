import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/theme/app_theme.dart';
import 'package:spendsense/shared/widgets/data_kind_chip.dart';

void main() {
  testWidgets('labels each kind in words', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: const Scaffold(
          body: Column(
            children: [
              DataKindChip(DataKind.expected),
              DataKindChip(DataKind.projected),
              DataKindChip(DataKind.whatIf),
              DataKindChip(DataKind.expected, label: 'Late'),
            ],
          ),
        ),
      ),
    );
    for (final t in ['Expected', 'Projected', 'What if', 'Late']) {
      expect(find.text(t), findsOneWidget);
    }
  });
}
