import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

Future<FakeAccountRepository> _open(
  WidgetTester tester, {
  FakeAccountRepository? repo,
}) async {
  final r = repo ?? FakeAccountRepository();
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      overrides: [accountRepositoryProvider.overrideWithValue(r)],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('More'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Accounts'));
  await tester.pumpAndSettle();
  return r;
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _tap(WidgetTester tester, Finder f) async {
  if (f.evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      f,
      200,
      scrollable: find.byType(Scrollable).last,
    );
  }
  await tester.ensureVisible(f);
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  group('add an account (11.1.5, 11.1.6)', () {
    testWidgets('creates it and shows it in the list', (tester) async {
      final repo = await _open(tester);
      await _tap(tester, find.text('Add account'));
      await tester.enterText(_field('Account name'), 'Wallet');
      await tester.enterText(_field('Current balance'), '45.50');
      await _tap(tester, find.text('Cash'));
      await _tap(tester, find.widgetWithText(FilledButton, 'Add account'));

      expect(repo.calls, ['create Wallet CASH 4550']);
      expect(find.text('Account added'), findsOneWidget);
      expect(find.text('Wallet'), findsOneWidget);
      expect(find.text('GH₵45.50'), findsOneWidget);
    });

    testWidgets('validates name and balance', (tester) async {
      final repo = await _open(tester);
      await _tap(tester, find.text('Add account'));
      await tester.enterText(_field('Current balance'), 'abc');
      await _tap(tester, find.widgetWithText(FilledButton, 'Add account'));
      expect(find.text('Give the account a name.'), findsOneWidget);
      expect(find.text('Enter an amount like 150 or 150.50.'), findsOneWidget);
      expect(repo.calls, isEmpty);
    });

    testWidgets('shows a server error and stays on the form', (tester) async {
      final repo = await _open(tester);
      await _tap(tester, find.text('Add account'));
      repo.failure = const AppFailure(
        FailureKind.validation,
        message: 'Only GHS accounts are supported for now.',
      );
      await tester.enterText(_field('Account name'), 'Wallet');
      await tester.enterText(_field('Current balance'), '0');
      await _tap(tester, find.widgetWithText(FilledButton, 'Add account'));
      expect(
        find.text('Only GHS accounts are supported for now.'),
        findsOneWidget,
      );
      expect(find.widgetWithText(FilledButton, 'Add account'), findsOneWidget);
    });
  });

  group('details and editing (11.1.7, 11.1.8)', () {
    testWidgets('shows the server balance and details', (tester) async {
      await _open(tester);
      await _tap(tester, find.text('MTN MoMo'));
      expect(find.text('Balance'), findsOneWidget);
      expect(find.text('GH₵1,250.50'), findsOneWidget);
      expect(find.text('Mobile Money'), findsOneWidget);
      expect(find.text('Active'), findsOneWidget);
    });

    testWidgets('renames; type and currency are fixed', (tester) async {
      final repo = await _open(tester);
      await _tap(tester, find.text('MTN MoMo'));
      await _tap(tester, find.byTooltip('Edit account'));
      expect(find.textContaining("can't change after"), findsOneWidget);
      expect(find.text('Current balance'), findsNothing);
      await tester.enterText(_field('Account name'), 'MoMo wallet');
      await _tap(tester, find.widgetWithText(FilledButton, 'Save changes'));
      expect(repo.calls, ['update a1 MoMo wallet -']);
      expect(find.text('Changes saved'), findsOneWidget);
      expect(find.text('MoMo wallet'), findsWidgets);
    });

    testWidgets('archives after confirming, then restores', (tester) async {
      final repo = await _open(tester);
      await _tap(tester, find.text('MTN MoMo'));
      await _tap(tester, find.text('Archive account'));
      expect(find.text('Archive this account?'), findsOneWidget);
      await _tap(tester, find.text('Cancel'));
      expect(repo.calls, isEmpty);

      await _tap(tester, find.text('Archive account'));
      await _tap(tester, find.widgetWithText(TextButton, 'Archive'));
      expect(repo.calls, ['update a1 - false']);
      expect(find.text('Archived'), findsOneWidget);
      await _tap(tester, find.text('Restore account'));
      expect(repo.calls.last, 'update a1 - true');
      expect(find.text('Active'), findsOneWidget);
    });

    testWidgets('a missing account shows a calm error', (tester) async {
      final repo = await _open(tester);
      repo.accounts.clear();
      repo.accounts.add(testAccount(id: 'other'));
      await tester.pumpAndSettle();
      await _tap(tester, find.text('MTN MoMo'));
      expect(
        find.text("We couldn't find that. It may have been removed."),
        findsOneWidget,
      );
    });
  });
}
