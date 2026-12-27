import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/authentication/presentation/pages/welcome_page.dart';
import 'package:spendsense/app/theme/app_colors.dart';
import 'package:spendsense/app/theme/app_theme.dart';
import 'package:spendsense/app/theme/app_typography.dart';
import 'package:spendsense/app/theme/finance_colors.dart';
import '../../helpers/test_app.dart';

void main() {
  group('AppTheme.light', () {
    final theme = AppTheme.light();

    test('uses the brand colour tokens', () {
      expect(theme.colorScheme.primary, AppColors.primary);
      expect(theme.colorScheme.secondary, AppColors.secondary);
      expect(theme.colorScheme.tertiary, AppColors.tertiary);
      expect(theme.colorScheme.error, AppColors.error);
      expect(theme.colorScheme.surface, AppColors.surface);
    });

    test('exposes semantic finance colours; expenses are not red', () {
      final finance = theme.extension<FinanceColors>()!;
      expect(finance.income, AppColors.income);
      expect(finance.hypothetical, AppColors.hypothetical);
      expect(finance.expense, isNot(AppColors.error));
    });

    test('uses Inter with tabular figures for large amounts', () {
      expect(theme.textTheme.bodyLarge!.fontFamily, AppTypography.fontFamily);
      expect(
        theme.textTheme.displaySmall!.fontFeatures,
        AppTypography.tabularFigures,
      );
    });
  });

  testWidgets('sample screen renders using the application theme', (
    tester,
  ) async {
    await tester.pumpWidget(testApp());

    expect(find.byType(WelcomePage), findsOneWidget);
    final context = tester.element(find.byType(WelcomePage));
    expect(Theme.of(context).colorScheme.primary, AppColors.primary);
    expect(context.financeColors.income, AppColors.income);

    final headline = tester.widget<Text>(
      find.text('Know where your money stands'),
    );
    expect(headline.style, Theme.of(context).textTheme.headlineSmall);

    final buttonSize = tester.getSize(find.byType(FilledButton));
    expect(buttonSize.height, greaterThanOrEqualTo(48));
  });

  testWidgets('sample screen survives 2x text scaling', (tester) async {
    await tester.pumpWidget(testApp(textScale: 2));
    expect(tester.takeException(), isNull);
  });
}
