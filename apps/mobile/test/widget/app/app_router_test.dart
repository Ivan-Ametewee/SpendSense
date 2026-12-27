import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/app.dart';
import 'package:spendsense/features/authentication/presentation/pages/register_page.dart';
import 'package:spendsense/features/authentication/presentation/pages/sign_in_page.dart';
import 'package:spendsense/features/authentication/presentation/pages/welcome_page.dart';

void main() {
  testWidgets('welcome leads to registration and sign-in', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: SpendSenseApp()));
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
    await tester.pumpAndSettle();
    expect(find.byType(RegisterPage), findsOneWidget);

    await tester.tap(find.text('Already have an account? Sign in'));
    await tester.pumpAndSettle();
    expect(find.byType(SignInPage), findsOneWidget);

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);

    await tester.tap(
      find.widgetWithText(OutlinedButton, 'I already have an account'),
    );
    await tester.pumpAndSettle();
    expect(find.byType(SignInPage), findsOneWidget);
  });
}
