import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/database/database_providers.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/network/network_providers.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../dashboard/presentation/providers/dashboard_providers.dart';
import '../../../transactions/presentation/providers/transaction_providers.dart';
import '../../data/offline_store.dart';
import '../../data/sync_api.dart';
import '../../domain/sync.dart';

final offlineStoreProvider = Provider<OfflineStore>(
  (ref) => OfflineStore(ref.watch(appDatabaseProvider)),
);

final syncApiProvider = Provider<SyncApi>(
  (ref) => ApiSyncApi(ref.watch(apiClientProvider)),
);

/// Task 14.2.2: the user's entries still on the phone.
final pendingEntriesProvider = StreamProvider.autoDispose<List<PendingEntry>>((
  ref,
) {
  final userId = ref.watch(currentUserIdProvider);
  if (userId == null) return Stream.value(const []);
  return ref.watch(offlineStoreProvider).watchEntries(userId);
});

/// Fetches a list, keeping a copy for offline use; offline, returns the
/// copy (Tasks 14.1.4-14.1.5). Online errors still surface.
Future<List<T>> withOfflineCopy<T>({
  required Future<List<T>> Function() fetch,
  required Future<void> Function(List<T>) save,
  required Future<List<T>> Function() saved,
}) async {
  try {
    final list = await fetch();
    try {
      await save(list);
    } on Object {
      // A failed cache write mustn't fail the screen.
    }
    return list;
  } on AppFailure catch (e) {
    if (!isOffline(e)) rethrow;
    final copy = await saved();
    if (copy.isEmpty) rethrow;
    return copy;
  }
}

class SyncProgress {
  const SyncProgress({
    this.syncing = false,
    this.offline = false,
    this.lastSyncAt,
  });

  final bool syncing;

  /// The last attempt couldn't reach the server.
  final bool offline;
  final DateTime? lastSyncAt;
}

/// How often the queue is checked while the app is open.
const syncInterval = Duration(minutes: 1);

/// Tasks 14.3.3-14.3.8: sends queued changes and applies the answers.
class SyncEngine extends Notifier<SyncProgress> {
  Timer? _timer;

  OfflineStore get _store => ref.read(offlineStoreProvider);

  @override
  SyncProgress build() {
    ref.listen(currentUserIdProvider, (before, now) {
      if (now == null && before != null) unawaited(_store.clearCaches());
      // After build: sync() reads this notifier's state.
      if (now != null) scheduleMicrotask(() => unawaited(sync()));
    }, fireImmediately: true);
    _timer = Timer.periodic(syncInterval, (_) => sync());
    ref.onDispose(() => _timer?.cancel());
    return const SyncProgress();
  }

  /// "Sync now": everything waiting is sent, whatever its retry time.
  Future<void> syncNow() async {
    final userId = ref.read(currentUserIdProvider);
    if (userId == null) return;
    await _store.wakeAll(userId);
    await sync();
  }

  /// 14.3.10: send a conflicted or failed entry again.
  Future<void> resend(String operationId) async {
    await _store.resend(operationId);
    await sync();
  }

  Future<void> discard(String operationId) => _store.discard(operationId);

  Future<void>? _running;

  /// Sends what's due. A call while one is running joins it, so an
  /// operation is never sent twice at once.
  Future<void> sync({DateTime? now}) => _running ??= _sync(
    now ?? DateTime.now(),
  ).whenComplete(() => _running = null);

  Future<void> _sync(DateTime at) async {
    final userId = ref.read(currentUserIdProvider);
    if (userId == null) return;
    final ops = await _store.due(userId, at);
    if (ops.isEmpty || !ref.mounted) return;
    state = SyncProgress(syncing: true, lastSyncAt: state.lastSyncAt);
    var synced = false;
    try {
      final results = await ref
          .read(syncApiProvider)
          .push(await _store.deviceId(), ops);
      final byId = {for (final r in results) r.operationId: r};
      for (final op in ops) {
        final r = byId[op.operationId];
        switch (r?.outcome) {
          case SyncOutcome.synced:
            await _store.acknowledge(op.operationId);
            synced = true;
          case SyncOutcome.conflict:
            await _store.hold(op.operationId, SyncState.conflict, r!.message);
          case SyncOutcome.failed:
            await _store.hold(op.operationId, SyncState.failed, r!.message);
          case SyncOutcome.retry || null:
            await _store.later(op, at);
        }
      }
      if (ref.mounted) state = SyncProgress(lastSyncAt: at);
    } on AppFailure catch (e) {
      for (final op in ops) {
        await _store.later(op, at);
      }
      if (ref.mounted) {
        state = SyncProgress(
          offline: isOffline(e),
          lastSyncAt: state.lastSyncAt,
        );
      }
    }
    if (synced && ref.mounted) {
      ref
        ..invalidate(transactionsProvider)
        ..invalidate(accountsProvider)
        ..invalidate(accountProvider)
        ..invalidate(overviewProvider);
    }
  }
}

final syncEngineProvider = NotifierProvider<SyncEngine, SyncProgress>(
  SyncEngine.new,
);
