import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/database/database_providers.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';
import 'package:spendsense/features/sync/data/offline_store.dart';
import 'package:spendsense/features/sync/domain/sync.dart';
import 'package:spendsense/features/sync/presentation/providers/sync_providers.dart';
import 'package:spendsense/features/transactions/data/transaction_repository.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/features/transactions/domain/transaction_filter.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_sync_api.dart';
import '../../helpers/test_app.dart' show memoryDatabase;

final _entry = NewTransaction(
  type: TransactionType.expense,
  accountId: 'a1',
  amountMinor: 1500,
  currency: 'GHS',
  date: DateTime.utc(2027, 1, 5, 9),
  description: 'Trotro',
);

void main() {
  late ProviderContainer c;
  late FakeSyncApi api;
  late OfflineStore store;
  late String me;
  final now = DateTime(2027, 1, 5, 12);

  setUp(() async {
    api = FakeSyncApi();
    final auth = FakeAuthRepository(signedIn: true);
    c = ProviderContainer(
      overrides: [
        authRepositoryProvider.overrideWithValue(auth),
        appDatabaseProvider.overrideWith(memoryDatabase),
        syncApiProvider.overrideWithValue(api),
      ],
    );
    addTearDown(c.dispose);
    store = c.read(offlineStoreProvider);
    me = c.read(currentUserIdProvider)!;
  });

  Future<List<PendingEntry>> entries() => store.watchEntries(me).first;
  SyncEngine engine() => c.read(syncEngineProvider.notifier);

  group('offline store (14.2.1-14.2.3, 14.3.1-14.3.3)', () {
    test('queues the API body under the entry key', () async {
      await store.saveTransaction(me, _entry, operationId: 'key-1', now: now);
      final due = await store.due(me, now);
      expect(due.single.operationId, 'key-1');
      expect(due.single.type, 'CREATE_TRANSACTION');
      expect(
        jsonDecode(due.single.payload),
        ApiTransactionRepository.bodyFor(_entry),
      );
      final e = (await entries()).single;
      expect(e.amount.minor, 1500);
      expect(e.state, SyncState.pending);
      expect(e.description, 'Trotro');
    });

    test("another user's entries are neither listed nor sent", () async {
      await store.saveTransaction(
        'someone-else',
        _entry,
        operationId: 'k',
        now: now,
      );
      expect(await entries(), isEmpty);
      expect(await store.due(me, now), isEmpty);
    });

    test('waits longer after each failed attempt (14.3.8)', () {
      expect(retryDelay(1), const Duration(seconds: 30));
      expect(retryDelay(2), const Duration(minutes: 1));
      expect(retryDelay(3), const Duration(minutes: 2));
      expect(retryDelay(20), const Duration(minutes: 30));
    });

    test('the device id is made once', () async {
      expect(await store.deviceId(), await store.deviceId());
    });

    test('accounts round-trip through the cache (14.1.5)', () async {
      await store.cacheAccounts([
        testAccount(),
        testAccount(id: 'a2', name: 'Wallet'),
      ]);
      final cached = await store.cachedAccounts();
      expect(cached.map((a) => a.name), ['MTN MoMo', 'Wallet']);
      expect(cached.first.balance, testAccount().balance);
      await store.clearCaches();
      expect(await store.cachedAccounts(), isEmpty);
    });
  });

  group('withOfflineCopy', () {
    test(
      'offline: the saved copy; online errors and an empty copy rethrow',
      () async {
        const offline = AppFailure(FailureKind.network);
        Future<List<int>> copy(List<int> l) async => l;
        expect(
          await withOfflineCopy<int>(
            fetch: () => throw offline,
            save: (_) async {},
            saved: () => copy([1]),
          ),
          [1],
        );
        expect(
          withOfflineCopy<int>(
            fetch: () => throw const AppFailure(FailureKind.server),
            save: (_) async {},
            saved: () => copy([1]),
          ),
          throwsA(isA<AppFailure>()),
        );
        expect(
          withOfflineCopy<int>(
            fetch: () => throw offline,
            save: (_) async {},
            saved: () => copy([]),
          ),
          throwsA(isA<AppFailure>()),
        );
      },
    );
  });

  group('sync engine (14.3.4-14.3.9)', () {
    setUp(
      () => store.saveTransaction(me, _entry, operationId: 'key-1', now: now),
    );

    test('synced: removed from the phone', () async {
      await engine().sync(now: now);
      expect(api.pushed.single.single.operationId, 'key-1');
      expect(await entries(), isEmpty);
      expect(c.read(syncEngineProvider).lastSyncAt, now);
    });

    test(
      'a conflict waits for the user with the reason, and is not resent',
      () async {
        api
          ..outcome = SyncOutcome.conflict
          ..message = 'This account is archived.';
        await engine().sync(now: now);
        final e = (await entries()).single;
        expect(e.state, SyncState.conflict);
        expect(e.error, 'This account is archived.');
        await engine().sync(now: now.add(const Duration(hours: 1)));
        expect(api.pushed, hasLength(1));
      },
    );

    test('Try again resends; Discard removes (14.3.10)', () async {
      api.outcome = SyncOutcome.failed;
      await engine().sync(now: now);
      api.outcome = SyncOutcome.synced;
      await engine().resend('key-1');
      expect(api.pushed, hasLength(2));
      expect(await entries(), isEmpty);

      await store.saveTransaction(me, _entry, operationId: 'key-2', now: now);
      await engine().discard('key-2');
      expect(await entries(), isEmpty);
    });

    test(
      'offline: kept, retried after a delay; Sync now skips the wait',
      () async {
        api.failure = const AppFailure(FailureKind.network);
        await engine().sync(now: now);
        expect(c.read(syncEngineProvider).offline, isTrue);
        expect(await store.due(me, now), isEmpty);
        expect(
          await store.due(me, now.add(const Duration(seconds: 30))),
          hasLength(1),
        );
        api.failure = null;
        await engine().syncNow();
        expect(await entries(), isEmpty);
        expect(c.read(syncEngineProvider).offline, isFalse);
      },
    );

    test('a server retry is kept for later', () async {
      api.outcome = SyncOutcome.retry;
      await engine().sync(now: now);
      final op = (await store.due(
        me,
        now.add(const Duration(minutes: 1)),
      )).single;
      expect(op.attempts, 1);
      expect((await entries()).single.state, SyncState.pending);
    });
  });
}
