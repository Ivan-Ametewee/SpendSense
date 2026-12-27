import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/debts/data/debt_repository.dart';
import 'package:spendsense/features/debts/domain/debt.dart';
import 'package:spendsense/features/debts/presentation/providers/debt_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_debt_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Future<void> _open(
  WidgetTester tester,
  FakeDebtRepository repo, {
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        debtRepositoryProvider.overrideWithValue(repo),
        transactionRepositoryProvider.overrideWithValue(
          FakeTransactionRepository([]),
        ),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('More'));
  await tester.pumpAndSettle();
  await tester.scrollUntilVisible(
    find.text('Debts').hitTestable(),
    100,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.tap(find.text('Debts'));
  await tester.pumpAndSettle();
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _tap(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  test('repository reads debts and sends repayments', () async {
    final debt = {
      'id': 'd1',
      'name': 'Loan',
      'type': 'MONEY_LENT',
      'principalAmount': '100000',
      'outstandingAmount': '40000',
      'currency': 'GHS',
      'dueDate': null,
      'status': 'PARTIALLY_PAID',
      'interestRate': null,
      'openingTransactionId': null,
      'createdAt': '2026-12-01T00:00:00.000Z',
    };
    final (api, http) = fakeApi(
      (r) => r.method == 'GET' ? (200, ok([debt])) : (201, ok(debt)),
    );
    final repo = ApiDebtRepository(api);
    final d = (await repo.list()).single;
    expect(d.kind, DebtKind.lent);
    expect(d.outstanding.minor, 40000);
    expect(d.isOpen, isTrue);
    await repo.create(
      name: 'Loan',
      kind: DebtKind.owed,
      principalMinor: 100000,
      currency: 'GHS',
    );
    expect(sentBody(http.requests.last), {
      'name': 'Loan',
      'type': 'MONEY_OWED',
      'principalAmount': '100000',
      'currency': 'GHS',
    });
    await repo.pay(
      'd1',
      amountMinor: 500,
      currency: 'GHS',
      accountId: 'a1',
      key: 'k',
    );
    expect(sentBody(http.requests.last), {
      'amount': '500',
      'currency': 'GHS',
      'accountId': 'a1',
    });
    expect(http.sentHeaders.last['Idempotency-Key'], 'k');
  });

  testWidgets('groups debts by direction; settled last (11.6.6)', (
    tester,
  ) async {
    await _open(
      tester,
      FakeDebtRepository([
        testDebt(outstanding: 60000),
        testDebt(
          id: 'd2',
          name: 'Kwame',
          kind: DebtKind.lent,
          principal: 20000,
        ),
        testDebt(id: 'd3', name: 'Old phone loan', outstanding: 0),
      ]),
    );
    expect(find.text('You owe'), findsOneWidget);
    expect(find.text('Owed to you'), findsOneWidget);
    expect(find.text('Settled'), findsOneWidget);
    expect(find.text('GH₵600.00'), findsOneWidget);
    expect(find.text('of GH₵1,000.00'), findsOneWidget);
    expect(find.text('Paid off'), findsOneWidget);
  });

  testWidgets('empty state', (tester) async {
    await _open(tester, FakeDebtRepository([]));
    expect(find.textContaining('No debts recorded'), findsOneWidget);
  });

  testWidgets('error state with retry', (tester) async {
    final repo = FakeDebtRepository()
      ..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Loan from Ama'), findsOneWidget);
  });

  testWidgets('adds money lent just now (11.6.7)', (tester) async {
    final repo = FakeDebtRepository([]);
    await _open(tester, repo);
    await tester.tap(find.text('Add debt'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Owed to me'));
    await tester.pumpAndSettle();
    await tester.enterText(_field('Who owes you?'), 'Kwame');
    await tester.enterText(_field('Amount'), '200');
    await _tap(tester, find.text('I lent this just now'));
    expect(find.text('From'), findsOneWidget);
    await _tap(tester, find.widgetWithText(FilledButton, 'Add debt'));
    expect(repo.calls, ['create Kwame MONEY_LENT 20000 a1']);
    expect(find.text('Debt added'), findsOneWidget);
    expect(find.text('Owed to you'), findsOneWidget);
  });

  testWidgets('an older debt moves no money', (tester) async {
    final repo = FakeDebtRepository([]);
    await _open(tester, repo);
    await tester.tap(find.text('Add debt'));
    await tester.pumpAndSettle();
    await tester.enterText(_field('Who or what is it?'), 'Bank loan');
    await tester.enterText(_field('Amount'), '5000');
    await _tap(tester, find.widgetWithText(FilledButton, 'Add debt'));
    expect(repo.calls, ['create Bank loan MONEY_OWED 500000 -']);
  });

  testWidgets('records a repayment, never more than is left (11.6.8)', (
    tester,
  ) async {
    final repo = FakeDebtRepository([testDebt(outstanding: 60000)]);
    await _open(tester, repo);
    await tester.tap(find.text('Loan from Ama'));
    await tester.pumpAndSettle();
    expect(find.text('GH₵600.00 left of GH₵1,000.00.'), findsOneWidget);
    await tester.enterText(_field('Amount you paid'), '700');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record repayment'));
    expect(find.text('Only GH₵600.00 is left.'), findsOneWidget);
    expect(repo.calls, isEmpty);
    await tester.enterText(_field('Amount you paid'), '600');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record repayment'));
    expect(repo.calls.single, startsWith('pay d1 60000 a1 key='));
    expect(find.text('Repayment recorded'), findsOneWidget);
    expect(find.text('Paid off'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, FakeDebtRepository(), textScale: 2);
    await tester.tap(find.text('Loan from Ama'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
