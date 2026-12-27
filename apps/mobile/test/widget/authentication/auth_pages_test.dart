import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/app.dart';
import 'package:spendsense/app/router/app_router.dart';
import 'package:spendsense/app/router/route_names.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/domain/auth_repository.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';
import 'package:spendsense/features/dashboard/presentation/pages/home_page.dart';

import '../../helpers/fake_auth_repository.dart';

Future<FakeAuthRepository> _open(
  WidgetTester tester,
  String path, {
  FakeAuthRepository? auth,
  double textScale = 1,
}) async {
  final repo = auth ?? FakeAuthRepository();
  final container = ProviderContainer(
    overrides: [authRepositoryProvider.overrideWithValue(repo)],
  );
  addTearDown(container.dispose);
  await tester.pumpWidget(
    MediaQuery(
      data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
      child: UncontrolledProviderScope(
        container: container,
        child: const SpendSenseApp(),
      ),
    ),
  );
  container.read(appRouterProvider).go(path);
  await tester.pumpAndSettle();
  return repo;
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

void main() {
  group('sign in (10.2.2, 10.2.4)', () {
    testWidgets('validates before calling the server', (tester) async {
      final auth = await _open(tester, RoutePaths.signIn);
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pump();
      expect(find.text('Enter your email address.'), findsOneWidget);
      expect(find.text('Enter your password.'), findsOneWidget);
      expect(auth.calls, isEmpty);
    });

    testWidgets('validates a field when the user leaves it', (tester) async {
      await _open(tester, RoutePaths.signIn);
      await tester.enterText(_field('Email'), 'ama@');
      await tester.tap(_field('Password'));
      await tester.pump();
      expect(find.text('Enter a valid email address.'), findsOneWidget);
    });

    testWidgets('signs in and goes home', (tester) async {
      final auth = await _open(tester, RoutePaths.signIn);
      await tester.enterText(_field('Email'), ' ama@example.com ');
      await tester.enterText(_field('Password'), 'secret-pass');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pumpAndSettle();
      expect(auth.calls, ['signIn ama@example.com']);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets('shows a calm error from the server', (tester) async {
      final auth = FakeAuthRepository()
        ..failure = const AppFailure(
          FailureKind.validation,
          message: "That email and password don't match.",
        );
      await _open(tester, RoutePaths.signIn, auth: auth);
      await tester.enterText(_field('Email'), 'ama@example.com');
      await tester.enterText(_field('Password'), 'wrong-pass');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await tester.pumpAndSettle();
      expect(find.text("That email and password don't match."), findsOneWidget);
      expect(find.byType(HomePage), findsNothing);
    });

    testWidgets('the password can be shown', (tester) async {
      await _open(tester, RoutePaths.signIn);
      TextField pw() => tester.widget<TextField>(
        find.descendant(
          of: _field('Password'),
          matching: find.byType(TextField),
        ),
      );
      expect(pw().obscureText, isTrue);
      await tester.tap(find.byTooltip('Show password'));
      await tester.pump();
      expect(pw().obscureText, isFalse);
    });
  });

  group('register (10.2.3, 10.2.4)', () {
    Future<void> fill(WidgetTester tester, String pw, String confirm) async {
      await tester.enterText(_field('Email'), 'kofi@example.com');
      await tester.enterText(_field('Password'), pw);
      await tester.enterText(_field('Confirm password'), confirm);
      await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
      await tester.pumpAndSettle();
    }

    testWidgets('checks password length and confirmation', (tester) async {
      final auth = await _open(tester, RoutePaths.register);
      await fill(tester, 'short', 'other');
      expect(find.text('Use at least 8 characters.'), findsOneWidget);
      expect(find.text("The passwords don't match."), findsOneWidget);
      expect(auth.calls, isEmpty);
    });

    testWidgets('signed in straight away goes home', (tester) async {
      final auth = await _open(tester, RoutePaths.register);
      await fill(tester, 'long-enough', 'long-enough');
      expect(auth.calls, ['signUp kofi@example.com']);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets('asks to confirm the email when required', (tester) async {
      await _open(
        tester,
        RoutePaths.register,
        auth: FakeAuthRepository(outcome: SignUpOutcome.confirmEmail),
      );
      await fill(tester, 'long-enough', 'long-enough');
      expect(find.text('Check your email'), findsOneWidget);
      expect(find.textContaining('kofi@example.com'), findsOneWidget);
      await tester.tap(find.text('Go to sign in'));
      await tester.pumpAndSettle();
      expect(find.text('Welcome back'), findsOneWidget);
    });
  });

  testWidgets('auth screens survive 2x text', (tester) async {
    for (final path in [
      RoutePaths.welcome,
      RoutePaths.signIn,
      RoutePaths.register,
    ]) {
      await _open(tester, path, textScale: 2);
      expect(tester.takeException(), isNull, reason: path);
    }
  });
}
