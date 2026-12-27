import 'package:spendsense/core/database/database_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/providers/app_providers.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/features/transactions/domain/transaction_filter.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';

import '../helpers/fake_auth_repository.dart';
import '../helpers/fake_transaction_repository.dart';
import '../helpers/test_app.dart' show memoryDatabase;

void main() {
  late FakeTransactionRepository repo;
  late ProviderContainer c;
  const all = TransactionFilter();

  setUp(() {
    repo = FakeTransactionRepository([
      for (var i = 0; i < 5; i++) testTransaction(id: 't$i'),
    ], 2);
    c = ProviderContainer(
      retry: noAutomaticRetry,
      overrides: [
        appDatabaseProvider.overrideWith(memoryDatabase),
        authRepositoryProvider.overrideWithValue(
          FakeAuthRepository(signedIn: true),
        ),
        transactionRepositoryProvider.overrideWithValue(repo),
      ],
    );
    addTearDown(c.dispose);
    final sub = c.listen(transactionsProvider(all), (_, _) {});
    addTearDown(sub.close);
  });

  List<String> ids() =>
      c.read(transactionsProvider(all)).value!.items.map((t) => t.id).toList();

  test('loads pages until there are no more', () async {
    await c.read(transactionsProvider(all).future);
    expect(ids(), ['t0', 't1']);
    final notifier = c.read(transactionsProvider(all).notifier);
    await notifier.loadMore();
    await notifier.loadMore();
    expect(ids(), ['t0', 't1', 't2', 't3', 't4']);
    expect(c.read(transactionsProvider(all)).value!.hasMore, isFalse);
    await notifier.loadMore();
    expect(repo.calls, ['list -', 'list 2', 'list 4']);
  });

  test('a failed page keeps what was loaded, and can be retried', () async {
    await c.read(transactionsProvider(all).future);
    repo.failure = const AppFailure(FailureKind.network);
    final notifier = c.read(transactionsProvider(all).notifier);
    await notifier.loadMore();
    final state = c.read(transactionsProvider(all)).value!;
    expect(state.items, hasLength(2));
    expect(state.loadMoreError?.kind, FailureKind.network);
    await notifier.loadMore(); // scrolling: no automatic retry
    expect(ids(), hasLength(2));
    await notifier.loadMore(retry: true);
    expect(ids(), hasLength(4));
    expect(c.read(transactionsProvider(all)).value!.loadMoreError, isNull);
  });

  test('recording a transaction reloads the list from the start', () async {
    await c.read(transactionsProvider(all).future);
    await c
        .read(transactionActionsProvider)
        .create(
          NewTransaction(
            type: TransactionType.income,
            accountId: 'a1',
            amountMinor: 500,
            currency: 'GHS',
            date: DateTime.now(),
          ),
          key: 'k',
        );
    await c.read(transactionsProvider(all).future);
    expect(ids().first, 't6');
  });
}
