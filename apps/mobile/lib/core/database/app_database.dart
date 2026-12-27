import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';

part 'app_database.g.dart';

/// Task 14.1.5: accounts as last fetched, for entry while offline. The
/// server's JSON is kept as-is so the cache can't drift from the model.
class CachedAccounts extends Table {
  TextColumn get id => text()();
  IntColumn get position => integer()();
  TextColumn get json => text()();

  @override
  Set<Column> get primaryKey => {id};
}

/// Task 14.1.4: categories as last fetched.
class CachedCategories extends Table {
  TextColumn get id => text()();
  IntColumn get position => integer()();
  TextColumn get json => text()();

  @override
  Set<Column> get primaryKey => {id};
}

/// Task 14.1.3: income or expenses recorded on this phone and not yet
/// accepted by the server. Rows go once synced.
class LocalTransactions extends Table {
  /// The device's id for the entry (Task 14.3.2).
  TextColumn get id => text()();
  TextColumn get operationId => text()();

  /// Whose entry it is; only that user sees or syncs it.
  TextColumn get userId => text()();
  TextColumn get accountId => text()();
  TextColumn get categoryId => text().nullable()();

  /// INCOME or EXPENSE.
  TextColumn get type => text()();

  /// Integer minor units, never a double.
  IntColumn get amountMinor => integer()();
  TextColumn get currency => text()();
  TextColumn get description => text().nullable()();
  DateTimeColumn get transactionDate => dateTime()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

/// Task 14.1.6: the durable queue of changes to send (spec §22).
class SyncQueue extends Table {
  /// Stable for the operation's life; also its idempotency key.
  TextColumn get operationId => text()();

  TextColumn get userId => text()();

  /// e.g. CREATE_TRANSACTION.
  TextColumn get type => text()();
  TextColumn get entityId => text()();

  /// The API payload as JSON.
  TextColumn get payload => text()();

  /// PENDING, CONFLICT or FAILED (the last two wait for the user).
  TextColumn get status => text().withDefault(const Constant('PENDING'))();
  IntColumn get attempts => integer().withDefault(const Constant(0))();
  DateTimeColumn get nextAttemptAt => dateTime().nullable()();

  /// The server's message for a conflict or failure.
  TextColumn get lastError => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {operationId};
}

/// Small settings for sync, e.g. this install's device id.
class KeyValues extends Table {
  TextColumn get key => text()();
  TextColumn get value => text()();

  @override
  Set<Column> get primaryKey => {key};
}

@DriftDatabase(
  tables: [
    CachedAccounts,
    CachedCategories,
    LocalTransactions,
    SyncQueue,
    KeyValues,
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase([QueryExecutor? executor])
    : super(executor ?? driftDatabase(name: 'spendsense'));

  @override
  int get schemaVersion => 1;

  /// Task 14.1.7: each schema change bumps [schemaVersion] and adds a step
  /// here, so data on the phone survives upgrades.
  @override
  MigrationStrategy get migration => MigrationStrategy(
    onCreate: (m) => m.createAll(),
    onUpgrade: (m, from, to) async {
      // No upgrades yet: version 1 is the first schema.
    },
  );

  /// Clears everything, e.g. on sign-out, so another user never sees it.
  Future<void> clear() => transaction(() async {
    for (final t in allTables) {
      await delete(t).go();
    }
  });
}
