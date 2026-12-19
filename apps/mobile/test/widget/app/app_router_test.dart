import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/app.dart';
import 'package:spendsense/features/authentication/presentation/pages/welcome_page.dart';
import 'package:spendsense/features/dashboard/presentation/pages/home_page.dart';

void main() {
  testWidgets('navigates between authentication and main app routes', (
    tester,
  ) async {
    await tester.pumpWidget(const ProviderScope(child: SpendSenseApp()));
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Get started'));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
    expect(find.byType(WelcomePage), findsNothing);

    await tester.tap(find.widgetWithText(OutlinedButton, 'Back to welcome'));
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);
  });
}
