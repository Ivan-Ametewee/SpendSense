import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/categories/presentation/providers/category_providers.dart';
import 'package:spendsense/features/income/presentation/pages/expected_income_page.dart';
import 'package:spendsense/features/income/presentation/providers/income_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_category_repository.dart';
import '../../helpers/fake_expected_income_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Future<void> _open(
  WidgetTester tester,
  FakeExpectedIncomeRepository repo, {
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        expectedIncomeRepositoryProvider.overrideWithValue(repo),
        transactionRepositoryProvider.overrideWithValue(
          FakeTransactionRepository([]),
        ),
        categoryRepositoryProvider.overrideWithValue(FakeCategoryRepository()),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([
            testAccount(),
            testAccount(id: 'a2', name: 'Wallet'),
          ]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('More'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Expected income'));
  await tester.pumpAndSettle();
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _tap(WidgetTester tester, Finder f) async {
  if (f.evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      f,
      100,
      scrollable: find
          .descendant(
            of: find.byType(BottomSheet).evaluate().isEmpty
                ? find.byType(Scaffold).last
                : find.byType(BottomSheet),
            matching: find.byType(Scrollable),
          )
          .first,
    );
  }
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  final now = DateTime.now();

  test('due text', () {
    final d = DateTime(2026, 12, 27, 10);
    expect(dueText(DateTime(2026, 12, 27), d), 'Due today');
    expect(dueText(DateTime(2026, 12, 28), d), 'Due tomorrow');
    expect(dueText(DateTime(2026, 12, 26), d), 'Was due yesterday');
    expect(dueText(DateTime(2027, 1, 5), d), 'Due Tue 5 Jan 2027');
    expect(dueText(DateTime(2026, 12, 20), d), 'Was due Sun 20 Dec');
  });

  testWidgets('lists open income marked as expected, late ones as late', (
    tester,
  ) async {
    await _open(
      tester,
      FakeExpectedIncomeRepository([
        testIncome(
          id: 'e1',
          notes: 'Client payment',
          date: now.subtract(const Duration(days: 3)),
        ),
        testIncome(id: 'e2', notes: 'Salary'),
      ]),
    );
    expect(find.text('Client payment'), findsOneWidget);
    expect(find.text('Late'), findsOneWidget);
    expect(find.text('Expected'), findsOneWidget);
    expect(find.text('Certain'), findsNWidgets(2));
    expect(find.text('GH₵3,000.00'), findsNWidgets(2));
  });

  testWidgets('empty state', (tester) async {
    await _open(tester, FakeExpectedIncomeRepository([]));
    expect(find.textContaining('Nothing expected yet'), findsOneWidget);
  });

  testWidgets('error state with retry', (tester) async {
    final failing = FakeExpectedIncomeRepository()
      ..failure = const AppFailure(FailureKind.server);
    await _open(tester, failing);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Salary'), findsOneWidget);
  });

  testWidgets('adds expected income (11.4.4, 11.4.5)', (tester) async {
    final repo = FakeExpectedIncomeRepository([]);
    await _open(tester, repo);
    await tester.tap(find.text('Add expected income'));
    await tester.pumpAndSettle();
    await _tap(
      tester,
      find.widgetWithText(FilledButton, 'Add expected income'),
    );
    expect(find.text('Say what the income is.'), findsOneWidget);
    expect(repo.calls, isEmpty);

    await tester.enterText(_field('What is it?'), 'Design job');
    await tester.enterText(_field('Amount'), '1500');
    await tester.tap(find.text('Not sure'));
    await _tap(
      tester,
      find.widgetWithText(FilledButton, 'Add expected income'),
    );
    expect(repo.calls, ['create 150000 GHS LOW Design job']);
    expect(find.text('Expected income added'), findsOneWidget);
    expect(find.text('Design job'), findsOneWidget);
  });

  testWidgets('confirms receipt of a different amount (11.4.6)', (
    tester,
  ) async {
    final repo = FakeExpectedIncomeRepository();
    await _open(tester, repo);
    await tester.tap(find.text('Salary'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextFormField, '3000.00'), findsOneWidget);
    await tester.enterText(_field('Amount received'), '2800');
    await _tap(tester, find.widgetWithText(FilledButton, 'Confirm received'));
    expect(repo.calls.single, startsWith('receive e1 a1 280000 - key='));
    expect(find.text('Income received'), findsOneWidget);
    expect(find.textContaining('Nothing expected yet'), findsOneWidget);
  });

  testWidgets('the expected amount is not resent; retry keeps the key', (
    tester,
  ) async {
    final repo = FakeExpectedIncomeRepository();
    await _open(tester, repo);
    await tester.tap(find.text('Salary'));
    await tester.pumpAndSettle();
    repo.failure = const AppFailure(FailureKind.timeout);
    await _tap(tester, find.widgetWithText(FilledButton, 'Confirm received'));
    expect(
      find.text('This is taking too long. Please try again.'),
      findsOneWidget,
    );
    await _tap(tester, find.widgetWithText(FilledButton, 'Confirm received'));
    expect(repo.calls, hasLength(2));
    expect(repo.calls.first, startsWith('receive e1 a1 - - key='));
    expect(repo.calls.map((c) => c.split('key=').last).toSet(), hasLength(1));
  });

  testWidgets("removes income that isn't coming", (tester) async {
    final repo = FakeExpectedIncomeRepository();
    await _open(tester, repo);
    await tester.tap(find.text('Salary'));
    await tester.pumpAndSettle();
    await _tap(tester, find.text("It's not coming"));
    await tester.tap(find.text('Remove'));
    await tester.pumpAndSettle();
    expect(repo.calls, ['cancel e1']);
    expect(find.text('Expected income removed'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, FakeExpectedIncomeRepository(), textScale: 2);
    await tester.tap(find.text('Salary'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
