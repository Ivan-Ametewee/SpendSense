import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/categories/presentation/providers/category_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_category_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Future<FakeTransactionRepository> _openRecord(
  WidgetTester tester, {
  FakeAccountRepository? accounts,
  FakeCategoryRepository? categories,
  double textScale = 1,
}) async {
  final repo = FakeTransactionRepository([]);
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        transactionRepositoryProvider.overrideWithValue(repo),
        categoryRepositoryProvider.overrideWithValue(
          categories ?? FakeCategoryRepository(),
        ),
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
  await tester.pumpAndSettle();
  await tester.tap(find.text('Record'));
  await tester.pumpAndSettle();
  return repo;
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _tap(WidgetTester tester, Finder f) async {
  if (f.hitTestable().evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      f.hitTestable(),
      100,
      scrollable: find.byType(Scrollable).first,
    );
  }
  await tester.tap(f);
  await tester.pumpAndSettle();
}

Future<void> _chooseAccount(
  WidgetTester tester,
  String label,
  String name,
) async {
  await _tap(
    tester,
    find.descendant(
      of: find
          .ancestor(of: find.text(label), matching: find.byType(Column))
          .first,
      matching: find.byType(DropdownButtonFormField<String>),
    ),
  );
  await tester.tap(find.text(name).last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('records an expense with a category (11.2.7, 11.2.11)', (
    tester,
  ) async {
    final repo = await _openRecord(tester);
    await tester.enterText(_field('Amount'), '12.50');
    await tester.enterText(_field('Note (optional)'), 'Trotro to work');
    await _tap(tester, find.text('Transport'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Record expense'));
    expect(repo.writes.single, startsWith('create EXPENSE 1250 a1 c1 key='));
    expect(find.text('Expense recorded'), findsOneWidget);
    expect(find.text('Trotro to work'), findsOneWidget);
  });

  testWidgets('records income with income categories only (11.2.6, 11.2.10)', (
    tester,
  ) async {
    final repo = await _openRecord(tester);
    await _tap(tester, find.text('Income'));
    expect(find.text('Transport'), findsNothing);
    await tester.enterText(_field('Amount'), '3000');
    await _chooseAccount(tester, 'Account', 'Wallet');
    await _tap(tester, find.text('Salary'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Record income'));
    expect(repo.writes.single, startsWith('create INCOME 300000 a2 c3 key='));
    expect(find.text('Income recorded'), findsOneWidget);
  });

  testWidgets('records a transfer between two accounts (11.2.8, 11.2.12)', (
    tester,
  ) async {
    final repo = await _openRecord(tester);
    await _tap(tester, find.text('Transfer'));
    await tester.enterText(_field('Amount'), '50');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record transfer'));
    expect(find.text('Choose where the money went.'), findsOneWidget);
    await _chooseAccount(tester, 'To', 'MTN MoMo');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record transfer'));
    expect(
      find.text('Choose a different account to move money to.'),
      findsOneWidget,
    );
    await _chooseAccount(tester, 'To', 'Wallet');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record transfer'));
    expect(repo.writes.single, startsWith('transfer 5000 a1->a2 key='));
    expect(find.text('Transfer recorded'), findsOneWidget);
  });

  testWidgets('validates the amount before sending (11.2.9)', (tester) async {
    final repo = await _openRecord(tester);
    await _tap(tester, find.widgetWithText(FilledButton, 'Record expense'));
    expect(find.text('Enter an amount.'), findsOneWidget);
    await tester.enterText(_field('Amount'), '0');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record expense'));
    expect(find.text('Enter an amount greater than zero.'), findsOneWidget);
    expect(repo.writes, isEmpty);
  });

  testWidgets('a retry after a failure reuses the same idempotency key', (
    tester,
  ) async {
    final repo = await _openRecord(tester);
    repo.failure = const AppFailure(FailureKind.server);
    await tester.enterText(_field('Amount'), '10');
    await _tap(tester, find.widgetWithText(FilledButton, 'Record expense'));
    expect(
      find.text(AppFailure.defaultMessage(FailureKind.server)),
      findsOneWidget,
    );
    await _tap(tester, find.widgetWithText(FilledButton, 'Record expense'));
    final keys = repo.writes.map((c) => c.split('key=').last).toSet();
    expect(repo.writes, hasLength(2));
    expect(keys, hasLength(1));
  });

  testWidgets('no accounts yet: points to adding one', (tester) async {
    await _openRecord(tester, accounts: FakeAccountRepository([]));
    expect(find.textContaining('Add an account first'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Add account'));
    await tester.pumpAndSettle();
    expect(find.text('Account name'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _openRecord(tester, textScale: 2);
    expect(tester.takeException(), isNull);
  });

  testWidgets('creates a category and selects it (11.3.4, 11.3.5)', (
    tester,
  ) async {
    final categories = FakeCategoryRepository();
    final repo = await _openRecord(tester, categories: categories);
    await tester.enterText(_field('Amount'), '40');
    await _tap(tester, find.text('New category'));
    expect(find.text('New category'), findsWidgets);
    await _tap(tester, find.widgetWithText(FilledButton, 'Add category'));
    expect(find.text('Enter a name.'), findsOneWidget);
    await tester.enterText(_field('Name'), ' Pets ');
    await tester.tap(find.byTooltip('pets'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Add category'));
    expect(categories.calls, ['create Pets EXPENSE pets']);
    // Back on the form, with the new category chosen.
    final chip = tester.widget<ChoiceChip>(
      find.widgetWithText(ChoiceChip, 'Pets'),
    );
    expect(chip.selected, isTrue);
    expect(find.widgetWithText(TextFormField, '40'), findsOneWidget);
    await _tap(tester, find.widgetWithText(FilledButton, 'Record expense'));
    expect(repo.writes.single, startsWith('create EXPENSE 4000 a1 c4 key='));
  });

  testWidgets('a money-in category switches a new entry to income', (
    tester,
  ) async {
    await _openRecord(tester);
    await _tap(tester, find.text('New category'));
    await tester.enterText(_field('Name'), 'Tips');
    await tester.tap(find.text('Money in'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Add category'));
    expect(find.text('Record income'), findsOneWidget);
    expect(
      tester
          .widget<ChoiceChip>(find.widgetWithText(ChoiceChip, 'Tips'))
          .selected,
      isTrue,
    );
  });
}
