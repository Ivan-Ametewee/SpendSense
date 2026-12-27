import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/categories/presentation/providers/category_providers.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_category_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

/// Opens the details of the first of [items].
Future<FakeTransactionRepository> _openDetails(
  WidgetTester tester,
  List<Transaction> items,
) async {
  final repo = FakeTransactionRepository(items);
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      overrides: [
        transactionRepositoryProvider.overrideWithValue(repo),
        categoryRepositoryProvider.overrideWithValue(FakeCategoryRepository()),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Transactions').last);
  await tester.pumpAndSettle();
  await tester.tap(find.text(items.first.title));
  await tester.pumpAndSettle();
  return repo;
}

Future<void> _tap(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

extension on Transaction {
  String get title => description ?? 'Expense';
}

void main() {
  testWidgets('reverses with a reason after confirming', (tester) async {
    final repo = await _openDetails(tester, [testTransaction(id: 't1')]);
    await _tap(tester, find.text('Reverse'));
    expect(find.text('Reverse this transaction?'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(repo.writes, isEmpty);

    await _tap(tester, find.text('Reverse'));
    await tester.enterText(_field('Reason (optional)'), 'Recorded twice');
    await tester.tap(find.widgetWithText(TextButton, 'Reverse'));
    await tester.pumpAndSettle();
    expect(repo.writes, ['reverse t1 Recorded twice']);
    expect(find.text('Transaction reversed'), findsOneWidget);
    // Reloaded: now marked reversed, linked, and no longer changeable.
    expect(find.text('Reversed'), findsOneWidget);
    expect(find.textContaining('See the reversal'), findsOneWidget);
    expect(find.text('Correct'), findsNothing);
  });

  testWidgets('a failed reversal says why and stays put', (tester) async {
    final repo = await _openDetails(tester, [testTransaction(id: 't1')]);
    repo.failure = const AppFailure(
      FailureKind.business,
      message: 'This transaction has already been reversed.',
    );
    await _tap(tester, find.text('Reverse'));
    await tester.tap(find.widgetWithText(TextButton, 'Reverse'));
    await tester.pumpAndSettle();
    expect(
      find.text('This transaction has already been reversed.'),
      findsOneWidget,
    );
  });

  testWidgets('corrects an expense from a prefilled form', (tester) async {
    final repo = await _openDetails(tester, [
      testTransaction(
        id: 't1',
        amount: 1500,
        description: 'Trotro',
        categoryId: 'c1',
      ),
    ]);
    await _tap(tester, find.text('Correct'));
    expect(find.text('Save correction'), findsOneWidget);
    expect(find.text('Income'), findsNothing); // kind is fixed
    expect(find.widgetWithText(TextFormField, '15.00'), findsOneWidget);
    expect(find.widgetWithText(TextFormField, 'Trotro'), findsOneWidget);

    await tester.enterText(_field('Amount'), '12');
    await tester.scrollUntilVisible(
      find.text('Why the change? (optional)'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.enterText(
      _field('Why the change? (optional)'),
      'Wrong amount',
    );
    await _tap(tester, find.widgetWithText(FilledButton, 'Save correction'));
    expect(repo.writes.first, 'correct t1 1200 Wrong amount');
    expect(find.text('Transaction corrected'), findsOneWidget);
    expect(find.text('Reversed'), findsOneWidget); // back on the original
  });

  testWidgets('transfers can be reversed but not corrected', (tester) async {
    await _openDetails(tester, [
      testTransaction(
        id: 't1',
        type: TransactionType.transfer,
        description: 'To savings',
        destinationAccountId: 'a1',
      ),
    ]);
    expect(find.text('Reverse'), findsOneWidget);
    expect(find.text('Correct'), findsNothing);
  });

  testWidgets('a reversal offers no changes', (tester) async {
    await _openDetails(tester, [
      testTransaction(id: 'r1', description: 'Reversal', reversalOfId: 't0'),
    ]);
    expect(find.text('Reverse'), findsNothing);
    expect(find.text('Correct'), findsNothing);
  });
}
