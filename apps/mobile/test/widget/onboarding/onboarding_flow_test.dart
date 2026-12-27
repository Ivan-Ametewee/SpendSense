import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/dashboard/presentation/pages/home_page.dart';
import 'package:spendsense/features/onboarding/presentation/pages/onboarding_intro_page.dart';
import 'package:spendsense/shared/enums/account_type.dart';

import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_onboarding_repository.dart';
import '../../helpers/test_app.dart';

Future<FakeOnboardingRepository> _start(
  WidgetTester tester, {
  FakeOnboardingRepository? onboarding,
  double textScale = 1,
}) async {
  final repo = onboarding ?? FakeOnboardingRepository(done: false);
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      onboarding: repo,
      textScale: textScale,
    ),
  );
  await tester.pumpAndSettle();
  return repo;
}

Future<void> _tapButton(WidgetTester tester, String label) async {
  await tester.tap(find.widgetWithText(FilledButton, label));
  await tester.pumpAndSettle();
}

Future<void> _reveal(WidgetTester tester, String text) =>
    tester.scrollUntilVisible(
      find.text(text),
      200,
      scrollable: find.byType(Scrollable).first,
    );

Future<void> _toBalance(WidgetTester tester) async {
  await _tapButton(tester, "Let's start");
  await _tapButton(tester, 'Continue'); // currency
  await _reveal(tester, 'Nigeria');
  await tester.tap(find.text('Nigeria'));
  await tester.pump();
  await _tapButton(tester, 'Continue'); // timezone
  await tester.enterText(find.byType(TextFormField), 'Wallet');
  await _reveal(tester, 'Cash');
  await tester.tap(find.text('Cash'));
  await tester.pump();
  await _tapButton(tester, 'Continue'); // account
}

void main() {
  testWidgets('a new user completes onboarding and lands on home', (
    tester,
  ) async {
    final repo = await _start(tester);
    expect(find.byType(OnboardingIntroPage), findsOneWidget);
    await _toBalance(tester);
    expect(find.text("What's in Wallet now?"), findsOneWidget);
    expect(find.text('GH₵'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), '1,250.50');
    await _tapButton(tester, 'Finish setup');

    expect(find.byType(HomePage), findsOneWidget);
    final draft = repo.completed.single;
    expect(draft.currency, 'GHS');
    expect(draft.timezone, 'Africa/Lagos');
    expect(draft.accountName, 'Wallet');
    expect(draft.accountType, AccountType.cash);
    expect(draft.openingBalanceMinor, 125050);
  });

  testWidgets('the account needs a name; the balance must be valid', (
    tester,
  ) async {
    final repo = await _start(tester);
    await _tapButton(tester, "Let's start");
    await _tapButton(tester, 'Continue');
    await _tapButton(tester, 'Continue');
    await _tapButton(tester, 'Continue');
    expect(find.text('Give the account a name.'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), 'MoMo');
    await _tapButton(tester, 'Continue');
    await tester.enterText(find.byType(TextFormField), '12.345');
    await _tapButton(tester, 'Finish setup');
    expect(find.text('Enter an amount like 150 or 150.50.'), findsOneWidget);
    expect(repo.completed, isEmpty);
  });

  testWidgets('a failed finish shows a calm error and can be retried', (
    tester,
  ) async {
    final repo = FakeOnboardingRepository(done: false)
      ..completeFailure = const AppFailure(FailureKind.network);
    await _start(tester, onboarding: repo);
    await _toBalance(tester);
    await tester.enterText(find.byType(TextFormField), '0');
    await _tapButton(tester, 'Finish setup');
    expect(find.textContaining("You're offline"), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);

    repo.completeFailure = null;
    await _tapButton(tester, 'Finish setup');
    expect(find.byType(HomePage), findsOneWidget);
    expect(repo.completed.single.openingBalanceMinor, 0);
  });

  testWidgets('finished users skip onboarding', (tester) async {
    await _start(tester, onboarding: FakeOnboardingRepository(done: true));
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('offline at launch: retry from the starting screen', (
    tester,
  ) async {
    final repo = FakeOnboardingRepository(done: true)
      ..checkFailure = const AppFailure(FailureKind.network);
    await _start(tester, onboarding: repo);
    expect(find.textContaining("You're offline"), findsOneWidget);
    repo.checkFailure = null;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('onboarding screens survive 2x text', (tester) async {
    await _start(tester, textScale: 2);
    expect(tester.takeException(), isNull);
    await _toBalance(tester);
    expect(tester.takeException(), isNull);
  });
}
