import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/database/app_database.dart';

void main() {
  late AppDatabase db;
  setUp(() => db = AppDatabase(NativeDatabase.memory()));
  tearDown(() => db.close());

  test('creates every table at version 1 (14.1.2, 14.1.7)', () async {
    expect(db.schemaVersion, 1);
    expect(db.allTables.map((t) => t.actualTableName).toSet(), {
      'cached_accounts',
      'cached_categories',
      'local_transactions',
      'sync_queue',
      'key_values',
    });
  });

  test('queue rows default to pending with no attempts (14.1.6)', () async {
    await db
        .into(db.syncQueue)
        .insert(
          SyncQueueCompanion.insert(
            operationId: 'op1',
            userId: 'u1',
            type: 'CREATE_TRANSACTION',
            entityId: 'tx1',
            payload: '{}',
            createdAt: DateTime(2027),
          ),
        );
    final row = await db.select(db.syncQueue).getSingle();
    expect(row.status, 'PENDING');
    expect(row.attempts, 0);
  });

  test('local transactions keep integer minor units (14.1.3)', () async {
    await db
        .into(db.localTransactions)
        .insert(
          LocalTransactionsCompanion.insert(
            id: 'tx1',
            operationId: 'op1',
            userId: 'u1',
            accountId: 'a1',
            type: 'EXPENSE',
            amountMinor: 900719925474099,
            currency: 'GHS',
            transactionDate: DateTime(2027, 1, 5),
            createdAt: DateTime(2027),
            description: const Value('Trotro'),
          ),
        );
    final row = await db.select(db.localTransactions).getSingle();
    expect(row.amountMinor, 900719925474099);
    expect(row.description, 'Trotro');
  });

  test('clear empties every table', () async {
    await db
        .into(db.cachedAccounts)
        .insert(
          CachedAccountsCompanion.insert(id: 'a1', position: 0, json: '{}'),
        );
    await db.clear();
    expect(await db.select(db.cachedAccounts).get(), isEmpty);
  });
}
