import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/theme/app_colors.dart';
import 'package:spendsense/app/theme/app_theme.dart';
import 'package:spendsense/shared/models/money.dart';
import 'package:spendsense/shared/widgets/money_text.dart';

Widget _host(Widget child) => MaterialApp(
  theme: AppTheme.light(),
  home: Scaffold(body: child),
);

Color? _color(WidgetTester t, String text) =>
    t.widget<Text>(find.text(text)).style?.color;

void main() {
  testWidgets('income is green with a plus; expense is plain with a minus', (
    tester,
  ) async {
    await tester.pumpWidget(
      _host(
        const Column(
          children: [
            MoneyText(Money(50000, 'GHS'), tone: MoneyTone.income),
            MoneyText(Money(12000, 'GHS'), tone: MoneyTone.expense),
          ],
        ),
      ),
    );
    expect(_color(tester, '+GH₵500.00'), AppColors.income);
    expect(_color(tester, '\u2212GH₵120.00'), isNot(AppColors.error));
    expect(find.bySemanticsLabel('minus 120.00 Ghanaian cedi'), findsOneWidget);
  });

  testWidgets('a negative balance is red with a warning icon', (tester) async {
    await tester.pumpWidget(_host(const MoneyText(Money(-25000, 'GHS'))));
    expect(_color(tester, '\u2212GH₵250.00'), AppColors.error);
    expect(find.byIcon(Icons.warning_amber_rounded), findsOneWidget);
    expect(find.bySemanticsLabel('minus 250.00 Ghanaian cedi'), findsOneWidget);
  });

  testWidgets('a positive balance has no icon', (tester) async {
    await tester.pumpWidget(_host(const MoneyText(Money(100, 'GHS'))));
    expect(find.text('GH₵1.00'), findsOneWidget);
    expect(find.byIcon(Icons.warning_amber_rounded), findsNothing);
  });
}
