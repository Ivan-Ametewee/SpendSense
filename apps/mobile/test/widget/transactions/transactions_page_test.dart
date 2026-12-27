import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Future<void> openTransactions(
  WidgetTester tester,
  FakeTransactionRepository repo, {
  FakeAccountRepository? accounts,
  double textScale = 1,
  bool settle = true,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        transactionRepositoryProvider.overrideWithValue(repo),
        accountRepositoryProvider.overrideWithValue(
          accounts ??
              FakeAccountRepository([
                testAccount(),
                testAccount(id: 'a2', name: 'Wallet'),
              ]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Transactions').last);
  settle ? await tester.pumpAndSettle() : await tester.pump();
}

/// The vertical transaction list (the filter bar scrolls sideways).
final _list = find
    .descendant(of: find.byType(ListView), matching: find.byType(Scrollable))
    .first;

void main() {
  final now = DateTime.now();
  final yesterday = now.subtract(const Duration(days: 1));

  testWidgets('loading shows skeletons (16.2.5)', (tester) async {
    final repo = FakeTransactionRepository([
      testTransaction(id: 't1', description: 'Trotro', date: now),
    ])..hold = Completer();
    await openTransactions(tester, repo, settle: false);
    expect(find.byType(SkeletonList), findsOneWidget);
    repo.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.text('Trotro'), findsOneWidget);
  });

  testWidgets('groups by day with signed amounts and account names', (
    tester,
  ) async {
    await openTransactions(
      tester,
      FakeTransactionRepository([
        testTransaction(id: 't1', description: 'Trotro', date: now),
        testTransaction(
          id: 't2',
          type: TransactionType.income,
          amount: 300000,
          description: 'Salary',
          date: yesterday,
        ),
        testTransaction(
          id: 't3',
          type: TransactionType.transfer,
          amount: 5000,
          description: null,
          destinationAccountId: 'a2',
          date: yesterday,
        ),
      ]),
    );
    expect(find.text('Today'), findsOneWidget);
    expect(find.text('Yesterday'), findsOneWidget);
    expect(find.text('\u2212GH₵15.00'), findsOneWidget);
    expect(find.text('+GH₵3,000.00'), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(ListTile),
        matching: find.text('Transfer'),
      ),
      findsOneWidget,
    );
    expect(find.text('MTN MoMo → Wallet'), findsOneWidget);
  });

  testWidgets('a reversal shows as money back; the original as reversed', (
    tester,
  ) async {
    await openTransactions(
      tester,
      FakeTransactionRepository([
        testTransaction(
          id: 'r1',
          description: 'Reversal: Recorded twice',
          reversalOfId: 't1',
        ),
        testTransaction(
          id: 't1',
          status: TransactionStatus.reversed,
          reversedById: 'r1',
        ),
      ]),
    );
    expect(find.text('+GH₵15.00'), findsOneWidget);
    expect(find.text('MTN MoMo · Reversal'), findsOneWidget);
    expect(find.text('MTN MoMo · Reversed'), findsOneWidget);
  });

  testWidgets('loads more pages as you scroll', (tester) async {
    final repo = FakeTransactionRepository([
      for (var i = 0; i < 30; i++)
        testTransaction(id: 't$i', description: 'Item $i', date: now),
    ], 10);
    await openTransactions(tester, repo);
    expect(find.text('Item 0'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Item 29'),
      500,
      scrollable: _list,
    );
    expect(repo.calls, ['list -', 'list 10', 'list 20']);
  });

  testWidgets('a failed page offers a retry and keeps the list', (
    tester,
  ) async {
    final repo = FakeTransactionRepository([
      for (var i = 0; i < 15; i++)
        testTransaction(id: 't$i', description: 'Item $i'),
    ], 10);
    await openTransactions(tester, repo);
    repo.failure = const AppFailure(FailureKind.network);
    await tester.scrollUntilVisible(
      find.text('Try again'),
      500,
      scrollable: _list,
    );
    expect(repo.calls, ['list -', 'list 10']);
    await tester.ensureVisible(find.text('Try again'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Item 14'),
      500,
      scrollable: _list,
    );
  });

  testWidgets('empty state', (tester) async {
    await openTransactions(tester, FakeTransactionRepository([]));
    expect(find.textContaining('No transactions yet'), findsOneWidget);
  });

  testWidgets('error state with retry', (tester) async {
    final failing = FakeTransactionRepository()
      ..failure = const AppFailure(FailureKind.server);
    await openTransactions(tester, failing);
    expect(find.text('Try again'), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Trotro'), findsOneWidget);
  });

  testWidgets('details show what the server recorded (11.2.5)', (tester) async {
    await openTransactions(
      tester,
      FakeTransactionRepository([
        testTransaction(
          id: 't1',
          status: TransactionStatus.reversed,
          reversedById: 'r1',
          description: 'Trotro',
        ),
        testTransaction(id: 'r1', reversalOfId: 't1', description: 'Reversal'),
      ]),
    );
    await tester.tap(find.text('Trotro'));
    await tester.pumpAndSettle();
    expect(find.text('Reversed'), findsOneWidget);
    expect(find.text('MTN MoMo'), findsOneWidget);
    await tester.tap(find.textContaining('See the reversal'));
    await tester.pumpAndSettle();
    expect(find.text('+GH₵15.00'), findsOneWidget);
    expect(
      find.textContaining('cancels an earlier transaction'),
      findsOneWidget,
    );
  });

  testWidgets('filters by kind and account (11.2.13)', (tester) async {
    final repo = FakeTransactionRepository([
      testTransaction(id: 't1', description: 'Trotro'),
      testTransaction(
        id: 't2',
        type: TransactionType.income,
        description: 'Salary',
        accountId: 'a2',
      ),
      testTransaction(id: 't3', description: 'Lunch', accountId: 'a2'),
    ]);
    await openTransactions(tester, repo);
    await tester.tap(find.widgetWithText(ChoiceChip, 'Income'));
    await tester.pumpAndSettle();
    expect(find.text('Salary'), findsOneWidget);
    expect(find.text('Trotro'), findsNothing);

    await tester.tap(find.widgetWithText(ChoiceChip, 'All'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Any account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Wallet').last);
    await tester.pumpAndSettle();
    expect(find.text('Lunch'), findsOneWidget);
    expect(find.text('Salary'), findsOneWidget);
    expect(find.text('Trotro'), findsNothing);
    expect(repo.filters.last.accountId, 'a2');

    await tester.tap(find.widgetWithText(ChoiceChip, 'Transfer'));
    await tester.pumpAndSettle();
    expect(find.text('Nothing matches these filters.'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Clear filters'));
    await tester.pumpAndSettle();
    expect(find.text('Trotro'), findsOneWidget);
    expect(find.text('Any account'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await openTransactions(tester, FakeTransactionRepository(), textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
