import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/categories/presentation/providers/category_providers.dart';
import 'package:spendsense/features/sync/domain/sync.dart';
import 'package:spendsense/features/sync/presentation/providers/sync_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_category_repository.dart';
import '../../helpers/fake_sync_api.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _tapVisible(WidgetTester tester, Finder f) async {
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

Future<(FakeTransactionRepository, FakeSyncApi)> _recordOffline(
  WidgetTester tester, {
  double textScale = 1,
}) async {
  final repo = FakeTransactionRepository([])
    ..failure = const AppFailure(FailureKind.network);
  final api = FakeSyncApi()..failure = const AppFailure(FailureKind.network);
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        transactionRepositoryProvider.overrideWithValue(repo),
        categoryRepositoryProvider.overrideWithValue(FakeCategoryRepository()),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
        syncApiProvider.overrideWithValue(api),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Transactions').last);
  await tester.pumpAndSettle();
  await tester.tap(find.text('Record'));
  await tester.pumpAndSettle();
  await tester.enterText(_field('Amount'), '15');
  repo.failure = const AppFailure(FailureKind.network); // the create call
  await _tapVisible(
    tester,
    find.widgetWithText(FilledButton, 'Record expense'),
  );
  return (repo, api);
}

void main() {
  testWidgets('offline, an expense is saved on the phone (14.2.1, 14.2.4)', (
    tester,
  ) async {
    final (repo, api) = await _recordOffline(tester);
    expect(
      find.text('Saved on this phone. It will sync when you\u2019re online.'),
      findsOneWidget,
    );
    expect(find.text('1 entry saved on this phone'), findsOneWidget);
    // Sent on the next sync (timer, sign-in or Sync now), not straight away.
    expect(api.pushed, isEmpty);
    expect(find.text('Waiting to sync.'), findsOneWidget);

    await tester.tap(find.text('1 entry saved on this phone'));
    await tester.pumpAndSettle();
    expect(find.text('Saved on this phone'), findsOneWidget);
    expect(find.text('−GH₵15.00'), findsOneWidget);
    expect(find.text('Pending sync'), findsOneWidget);

    // Back online: Sync now sends it under the same key it was made with.
    api.failure = null;
    await tester.tap(find.text('Sync now'));
    await tester.pumpAndSettle();
    expect(
      api.pushed.last.single.operationId,
      repo.writes.last.split('key=').last,
    );
    expect(find.text('Everything is synced.'), findsOneWidget);
  });

  testWidgets('a conflict asks the user; discarding removes it (14.3.10)', (
    tester,
  ) async {
    final (_, api) = await _recordOffline(tester);
    api
      ..failure = null
      ..outcome = SyncOutcome.conflict
      ..message = 'This account is archived.';
    await tester.tap(find.text('1 entry saved on this phone'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sync now'));
    await tester.pumpAndSettle();
    expect(find.text('Needs attention'), findsOneWidget);
    expect(find.text('This account is archived.'), findsOneWidget);
    await tester.tap(find.text('Discard'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(TextButton, 'Discard').last);
    await tester.pumpAndSettle();
    expect(find.text('Everything is synced.'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _recordOffline(tester, textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
