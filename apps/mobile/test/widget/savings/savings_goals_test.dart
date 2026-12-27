import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/savings/data/savings_repository.dart';
import 'package:spendsense/features/savings/presentation/providers/savings_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';
import 'package:spendsense/shared/enums/account_type.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_savings_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Future<void> _open(
  WidgetTester tester,
  FakeSavingsRepository repo, {
  FakeAccountRepository? accounts,
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        savingsRepositoryProvider.overrideWithValue(repo),
        transactionRepositoryProvider.overrideWithValue(
          FakeTransactionRepository([]),
        ),
        accountRepositoryProvider.overrideWithValue(
          accounts ??
              FakeAccountRepository([
                testAccount(),
                testAccount(
                  id: 'a2',
                  name: 'Susu box',
                  type: AccountType.savings,
                ),
              ]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('More'));
  await tester.pumpAndSettle();
  await tester.ensureVisible(find.text('Savings goals'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Savings goals'));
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
  test('repository reads goals and sends contributions', () async {
    final goal = {
      'id': 'g1',
      'name': 'Phone',
      'targetAmount': '200000',
      'currency': 'GHS',
      'targetDate': '2027-06-30',
      'status': 'ACTIVE',
      'progress': {
        'savedAmount': '50000',
        'remainingAmount': '150000',
        'percentComplete': 25,
        'achieved': false,
      },
      'createdAt': '2026-12-01T00:00:00.000Z',
    };
    final (api, http) = fakeApi(
      (r) => r.method == 'GET' ? (200, ok([goal])) : (201, ok(goal)),
    );
    final repo = ApiSavingsRepository(api);
    final g = (await repo.list()).single;
    expect(g.percent, 25);
    expect(g.remaining.minor, 150000);
    expect(g.targetDate, DateTime(2027, 6, 30));
    await repo.create(name: ' Phone ', targetMinor: 200000, currency: 'GHS');
    expect(sentBody(http.requests.last), {
      'name': 'Phone',
      'targetAmount': '200000',
      'currency': 'GHS',
    });
    await repo.contribute(
      'g1',
      amountMinor: 5000,
      currency: 'GHS',
      fromAccountId: 'a1',
      toAccountId: 'a2',
      key: 'k',
    );
    expect(sentBody(http.requests.last), {
      'amount': '5000',
      'currency': 'GHS',
      'sourceAccountId': 'a1',
      'destinationAccountId': 'a2',
    });
    expect(http.sentHeaders.last['Idempotency-Key'], 'k');
  });

  testWidgets('shows progress (11.6.2)', (tester) async {
    await _open(
      tester,
      FakeSavingsRepository([
        testGoal(),
        testGoal(id: 'g2', name: 'Phone', target: 100000, saved: 100000),
      ]),
    );
    expect(find.text('School fees'), findsOneWidget);
    expect(find.text('GH₵500.00'), findsOneWidget);
    expect(find.text('of GH₵2,000.00'), findsOneWidget);
    expect(find.text('25% · GH₵1,500.00 to go'), findsOneWidget);
    expect(find.text('Goal reached'), findsOneWidget);
  });

  testWidgets('empty state', (tester) async {
    await _open(tester, FakeSavingsRepository([]));
    expect(find.textContaining('No goals yet'), findsOneWidget);
  });

  testWidgets('error state with retry', (tester) async {
    final repo = FakeSavingsRepository()
      ..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('School fees'), findsOneWidget);
  });

  testWidgets('adds a goal (11.6.3)', (tester) async {
    final repo = FakeSavingsRepository([]);
    await _open(tester, repo);
    await tester.tap(find.text('Add goal'));
    await tester.pumpAndSettle();
    await _tap(tester, find.widgetWithText(FilledButton, 'Add goal'));
    expect(find.text('Enter a name.'), findsOneWidget);
    await tester.enterText(_field('What are you saving for?'), 'New phone');
    await tester.enterText(_field('Target'), '2500');
    expect(find.text('No date'), findsOneWidget);
    await _tap(tester, find.widgetWithText(FilledButton, 'Add goal'));
    expect(repo.calls, ['create New phone 250000 -']);
    expect(find.text('Goal added'), findsOneWidget);
    expect(find.text('New phone'), findsOneWidget);
  });

  testWidgets('saves towards a goal, into the savings account (11.6.4)', (
    tester,
  ) async {
    final repo = FakeSavingsRepository();
    await _open(tester, repo);
    await tester.tap(find.text('School fees'));
    await tester.pumpAndSettle();
    expect(find.text('Susu box'), findsOneWidget); // "Into" defaults here
    await tester.enterText(_field('Amount'), '100');
    await _tap(tester, find.widgetWithText(FilledButton, 'Add to savings'));
    expect(repo.calls.single, startsWith('contribute g1 10000 a1->a2 key='));
    expect(find.text('Savings added'), findsOneWidget);
    expect(find.text('30% · GH₵1,400.00 to go'), findsOneWidget);
  });

  testWidgets('needs two accounts to save', (tester) async {
    await _open(
      tester,
      FakeSavingsRepository(),
      accounts: FakeAccountRepository([testAccount()]),
    );
    await tester.tap(find.text('School fees'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Add a savings account'), findsOneWidget);
    expect(find.text('Add to savings'), findsNothing);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, FakeSavingsRepository(), textScale: 2);
    await tester.tap(find.text('School fees'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
