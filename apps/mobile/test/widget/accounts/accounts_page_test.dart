import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/pages/accounts_page.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/shared/enums/account_type.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

Future<void> _openAccounts(
  WidgetTester tester,
  FakeAccountRepository repo, {
  double textScale = 1,
  bool settle = true,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      overrides: [accountRepositoryProvider.overrideWithValue(repo)],
      textScale: textScale,
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('More'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Accounts'));
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
  }
}

void main() {
  testWidgets('lists active and archived accounts with balances', (
    tester,
  ) async {
    await _openAccounts(
      tester,
      FakeAccountRepository([
        testAccount(),
        testAccount(
          id: 'a2',
          name: 'Wallet',
          type: AccountType.cash,
          balance: -500,
        ),
        testAccount(
          id: 'a3',
          name: 'Old bank',
          type: AccountType.bank,
          isActive: false,
        ),
      ]),
    );
    expect(find.byType(AccountsPage), findsOneWidget);
    expect(find.text('MTN MoMo'), findsOneWidget);
    expect(find.text('GH₵1,250.50'), findsNWidgets(2));
    expect(find.text('\u2212GH₵5.00'), findsOneWidget);
    expect(find.text('Archived'), findsOneWidget);
    expect(find.text('Bank account · Archived'), findsOneWidget);
  });

  testWidgets('loading shows skeletons', (tester) async {
    final repo = FakeAccountRepository()..hold = Completer();
    await _openAccounts(tester, repo, settle: false);
    expect(find.byType(SkeletonList), findsOneWidget);
    repo.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.text('MTN MoMo'), findsOneWidget);
  });

  testWidgets('empty state', (tester) async {
    await _openAccounts(tester, FakeAccountRepository([]));
    expect(find.textContaining('No accounts yet'), findsOneWidget);
  });

  testWidgets('errors offer a retry', (tester) async {
    final repo = FakeAccountRepository()
      ..failure = const AppFailure(FailureKind.network);
    await _openAccounts(tester, repo);
    expect(find.textContaining("You're offline"), findsOneWidget);
    repo.failure = null;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('MTN MoMo'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _openAccounts(tester, FakeAccountRepository(), textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
