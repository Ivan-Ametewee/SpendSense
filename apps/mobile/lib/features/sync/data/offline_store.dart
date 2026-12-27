import 'dart:convert';

import 'package:drift/drift.dart';

import '../../../core/database/app_database.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/money.dart';
import '../../accounts/domain/account.dart';
import '../../categories/domain/category.dart';
import '../../transactions/data/transaction_repository.dart';
import '../../transactions/domain/transaction.dart';
import '../../transactions/domain/transaction_filter.dart';
import '../domain/sync.dart';

const createTransaction = 'CREATE_TRANSACTION';

/// Tasks 14.2-14.3: what the phone keeps for offline use.
class OfflineStore {
  OfflineStore(this._db);

  final AppDatabase _db;

  // --- Offline entries (14.2.1-14.2.3) ----------------------------------

  /// Records [entry] on the phone and queues it. [operationId] is the
  /// entry's idempotency key, so a request that did reach the server
  /// isn't applied twice (14.3.2).
  Future<void> saveTransaction(
    String userId,
    NewTransaction entry, {
    required String operationId,
    DateTime? now,
  }) {
    final id = newUuid();
    final at = now ?? DateTime.now();
    return _db.transaction(() async {
      await _db
          .into(_db.localTransactions)
          .insert(
            LocalTransactionsCompanion.insert(
              id: id,
              operationId: operationId,
              userId: userId,
              accountId: entry.accountId,
              categoryId: Value(entry.categoryId),
              type: entry.type.apiValue,
              amountMinor: entry.amountMinor,
              currency: entry.currency,
              description: Value(entry.description),
              transactionDate: entry.date,
              createdAt: at,
            ),
          );
      await _db
          .into(_db.syncQueue)
          .insert(
            SyncQueueCompanion.insert(
              operationId: operationId,
              userId: userId,
              type: createTransaction,
              entityId: id,
              payload: jsonEncode(ApiTransactionRepository.bodyFor(entry)),
              createdAt: at,
            ),
          );
    });
  }

  /// 14.2.2: the user's entries still on the phone, newest first.
  Stream<List<PendingEntry>> watchEntries(String userId) {
    final t = _db.localTransactions;
    final q = _db.syncQueue;
    final query =
        _db.select(t).join([
            innerJoin(q, q.operationId.equalsExp(t.operationId)),
          ])
          ..where(t.userId.equals(userId))
          ..orderBy([OrderingTerm.desc(t.transactionDate)]);
    return query.watch().map(
      (rows) => [for (final r in rows) _entry(r.readTable(t), r.readTable(q))],
    );
  }

  PendingEntry _entry(LocalTransaction t, SyncQueueData q) => PendingEntry(
    id: t.id,
    operationId: t.operationId,
    type: TransactionType.fromApi(t.type),
    amount: Money(t.amountMinor, t.currency),
    accountId: t.accountId,
    date: t.transactionDate,
    description: t.description,
    state: SyncState.parse(q.status),
    error: q.lastError,
  );

  // --- The queue (14.3.3, 14.3.7-14.3.8) --------------------------------

  /// Operations ready to send now, oldest first (at most [limit]).
  Future<List<SyncQueueData>> due(
    String userId,
    DateTime now, {
    int limit = 100,
  }) {
    final q = _db.syncQueue;
    return (_db.select(q)
          ..where(
            (r) =>
                r.userId.equals(userId) &
                r.status.equals(SyncState.pending.apiValue) &
                (r.nextAttemptAt.isNull() |
                    r.nextAttemptAt.isSmallerOrEqualValue(now)),
          )
          ..orderBy([(r) => OrderingTerm.asc(r.createdAt)])
          ..limit(limit))
        .get();
  }

  /// 14.3.7: the server has it; nothing is left on the phone.
  Future<void> acknowledge(String operationId) => _remove(operationId);

  /// The user chose to drop it (14.3.10).
  Future<void> discard(String operationId) => _remove(operationId);

  Future<void> _remove(String operationId) => _db.transaction(() async {
    await (_db.delete(
      _db.localTransactions,
    )..where((t) => t.operationId.equals(operationId))).go();
    await (_db.delete(
      _db.syncQueue,
    )..where((q) => q.operationId.equals(operationId))).go();
  });

  /// Waits for the user (conflict or failure) with the server's reason.
  Future<void> hold(String operationId, SyncState state, String? message) =>
      (_db.update(
        _db.syncQueue,
      )..where((q) => q.operationId.equals(operationId))).write(
        SyncQueueCompanion(
          status: Value(state.apiValue),
          lastError: Value(message),
        ),
      );

  /// 14.3.8: try again later, waiting longer after each failed attempt.
  Future<void> later(SyncQueueData op, DateTime now) {
    final attempts = op.attempts + 1;
    return (_db.update(
      _db.syncQueue,
    )..where((q) => q.operationId.equals(op.operationId))).write(
      SyncQueueCompanion(
        attempts: Value(attempts),
        nextAttemptAt: Value(now.add(retryDelay(attempts))),
      ),
    );
  }

  /// The user asked to send it again now.
  Future<void> resend(String operationId) =>
      (_db.update(
        _db.syncQueue,
      )..where((q) => q.operationId.equals(operationId))).write(
        const SyncQueueCompanion(
          status: Value('PENDING'),
          nextAttemptAt: Value(null),
          lastError: Value(null),
        ),
      );

  /// Makes everything that's waiting due now (e.g. "Sync now").
  Future<void> wakeAll(String userId) =>
      (_db.update(_db.syncQueue)..where(
            (q) =>
                q.userId.equals(userId) &
                q.status.equals(SyncState.pending.apiValue),
          ))
          .write(const SyncQueueCompanion(nextAttemptAt: Value(null)));

  // --- Caches (14.1.4-14.1.5) -------------------------------------------

  Future<void> cacheAccounts(List<Account> list) =>
      _replace(_db.cachedAccounts, [
        for (final (i, a) in list.indexed)
          CachedAccountsCompanion.insert(
            id: a.id,
            position: i,
            json: jsonEncode(a.toJson()),
          ),
      ]);

  Future<List<Account>> cachedAccounts() async => [
    for (final r in await (_db.select(
      _db.cachedAccounts,
    )..orderBy([(r) => OrderingTerm.asc(r.position)])).get())
      Account.fromJson(jsonDecode(r.json) as Map<String, dynamic>),
  ];

  Future<void> cacheCategories(List<Category> list) =>
      _replace(_db.cachedCategories, [
        for (final (i, c) in list.indexed)
          CachedCategoriesCompanion.insert(
            id: c.id,
            position: i,
            json: jsonEncode(c.toJson()),
          ),
      ]);

  Future<List<Category>> cachedCategories() async => [
    for (final r in await (_db.select(
      _db.cachedCategories,
    )..orderBy([(r) => OrderingTerm.asc(r.position)])).get())
      Category.fromJson(jsonDecode(r.json) as Map<String, dynamic>),
  ];

  /// On sign-out, so the next person doesn't see these. Queued entries
  /// stay: they belong to their user and sync when that user is back.
  Future<void> clearCaches() => _db.transaction(() async {
    await _db.delete(_db.cachedAccounts).go();
    await _db.delete(_db.cachedCategories).go();
  });

  Future<void> _replace<T extends Table, D>(
    TableInfo<T, D> table,
    List<Insertable<D>> rows,
  ) => _db.transaction(() async {
    await _db.delete(table).go();
    await _db.batch((b) => b.insertAll(table, rows));
  });

  // --- Settings ---------------------------------------------------------

  /// This install's id, made once (spec §22.1 deviceId).
  Future<String> deviceId() async {
    const key = 'deviceId';
    final kv = _db.keyValues;
    final found = await (_db.select(
      kv,
    )..where((r) => r.key.equals(key))).getSingleOrNull();
    if (found != null) return found.value;
    await _db
        .into(kv)
        .insert(
          KeyValuesCompanion.insert(key: key, value: newUuid()),
          mode: InsertMode.insertOrIgnore,
        );
    return (await (_db.select(
      kv,
    )..where((r) => r.key.equals(key))).getSingle()).value;
  }
}

/// 30 s, 1 min, 2 min, … up to 30 min between attempts.
Duration retryDelay(int attempts) {
  final seconds = 30 * (1 << (attempts - 1).clamp(0, 6));
  return Duration(seconds: seconds.clamp(30, 1800));
}
