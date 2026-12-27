import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/categories/presentation/providers/category_providers.dart';
import 'package:spendsense/features/commitments/domain/commitment.dart';
import 'package:spendsense/features/commitments/presentation/providers/commitment_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_category_repository.dart';
import '../../helpers/fake_commitment_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Future<void> _open(
  WidgetTester tester,
  FakeCommitmentRepository repo, {
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        commitmentRepositoryProvider.overrideWithValue(repo),
        transactionRepositoryProvider.overrideWithValue(
          FakeTransactionRepository([]),
        ),
        categoryRepositoryProvider.overrideWithValue(FakeCategoryRepository()),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('More'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Bills'));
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

  testWidgets('upcoming bills, overdue marked; income events left out', (
    tester,
  ) async {
    await _open(
      tester,
      FakeCommitmentRepository(
        bills: [
          testBill(
            id: 's1',
            name: 'Water',
            due: now.subtract(const Duration(days: 2)),
          ),
          testBill(id: 's2', name: 'Rent'),
          testBill(id: 's3', name: 'Pay day', isExpense: false),
        ],
      ),
    );
    expect(find.text('Water'), findsOneWidget);
    expect(find.text('Overdue'), findsOneWidget);
    expect(find.text('Rent'), findsOneWidget);
    expect(find.text('Pay day'), findsNothing);
  });

  testWidgets('all bills show recurrence and essential', (tester) async {
    await _open(
      tester,
      FakeCommitmentRepository(
        commitments: [
          testCommitment(),
          testCommitment(
            id: 'c2',
            name: 'Gym',
            recurrence: Recurrence.weekly,
            isMandatory: false,
            status: CommitmentStatus.paused,
          ),
        ],
      ),
    );
    await tester.tap(find.text('All bills'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Monthly · Due'), findsOneWidget);
    expect(find.textContaining('· Essential'), findsOneWidget);
    expect(find.text('Weekly · Paused'), findsOneWidget);
  });

  testWidgets('empty states', (tester) async {
    await _open(tester, FakeCommitmentRepository(commitments: [], bills: []));
    expect(find.textContaining('No bills due'), findsOneWidget);
    await tester.tap(find.text('All bills'));
    await tester.pumpAndSettle();
    expect(find.textContaining('No bills yet'), findsOneWidget);
  });

  testWidgets('error state with retry', (tester) async {
    final repo = FakeCommitmentRepository()
      ..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Rent'), findsOneWidget);
  });

  testWidgets('adds a weekly essential bill (11.5.4-11.5.6)', (tester) async {
    final repo = FakeCommitmentRepository(commitments: [], bills: []);
    await _open(tester, repo);
    await tester.tap(find.text('Add bill'));
    await tester.pumpAndSettle();
    await _tap(tester, find.widgetWithText(FilledButton, 'Add bill'));
    expect(find.text('Enter a name.'), findsOneWidget);
    await tester.enterText(_field('Name'), 'Trotro pass');
    await tester.enterText(_field('Amount'), '45');
    await tester.tap(find.widgetWithText(ChoiceChip, 'Weekly'));
    await tester.pumpAndSettle();
    expect(find.text('Next due on'), findsOneWidget);
    await _tap(tester, find.text('Essential'));
    await _tap(tester, find.widgetWithText(FilledButton, 'Add bill'));
    expect(repo.calls, ['create Trotro pass 4500 WEEKLY essential']);
    expect(find.text('Bill added'), findsOneWidget);
    expect(find.text('Trotro pass'), findsOneWidget);
  });

  testWidgets('a one-time bill is "due on"', (tester) async {
    await _open(tester, FakeCommitmentRepository());
    await tester.tap(find.text('Add bill'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(ChoiceChip, 'One time'));
    await tester.pumpAndSettle();
    expect(find.text('Due on'), findsOneWidget);
  });

  testWidgets('pays a bill (11.5.7, 11.5.8)', (tester) async {
    final repo = FakeCommitmentRepository();
    await _open(tester, repo);
    await tester.tap(find.text('Rent'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextFormField, '1200.00'), findsOneWidget);
    await _tap(tester, find.widgetWithText(FilledButton, 'Record payment'));
    expect(repo.calls.single, startsWith('pay s1 a1 - key='));
    expect(find.text('Payment recorded'), findsOneWidget);
    expect(find.textContaining('No bills due'), findsOneWidget);
  });

  testWidgets('a retried payment keeps its key; a new amount is sent', (
    tester,
  ) async {
    final repo = FakeCommitmentRepository();
    await _open(tester, repo);
    await tester.tap(find.text('Rent'));
    await tester.pumpAndSettle();
    await tester.enterText(_field('Amount paid'), '1150');
    repo.failure = const AppFailure(FailureKind.network);
    await _tap(tester, find.widgetWithText(FilledButton, 'Record payment'));
    expect(find.textContaining("You're offline"), findsOneWidget);
    await _tap(tester, find.widgetWithText(FilledButton, 'Record payment'));
    expect(repo.calls, hasLength(2));
    expect(repo.calls.first, startsWith('pay s1 a1 115000 key='));
    expect(repo.calls.map((c) => c.split('key=').last).toSet(), hasLength(1));
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, FakeCommitmentRepository(), textScale: 2);
    await tester.tap(find.text('Rent'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
