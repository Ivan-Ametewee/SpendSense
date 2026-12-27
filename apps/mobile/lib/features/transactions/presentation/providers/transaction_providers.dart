import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/network/network_providers.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../dashboard/presentation/providers/dashboard_providers.dart';
import '../../../sync/domain/sync.dart';
import '../../../sync/presentation/providers/sync_providers.dart';
import '../../data/transaction_repository.dart';
import '../../domain/transaction.dart';
import '../../domain/transaction_filter.dart';

final transactionRepositoryProvider = Provider<TransactionRepository>(
  (ref) => ApiTransactionRepository(ref.watch(apiClientProvider)),
);

/// The pages loaded so far for one filter.
class TransactionList {
  const TransactionList({
    required this.items,
    required this.nextCursor,
    this.loadingMore = false,
    this.loadMoreError,
  });

  final List<Transaction> items;
  final String? nextCursor;
  final bool loadingMore;

  /// Set when the last "load more" failed; the loaded items stay.
  final AppFailure? loadMoreError;

  bool get hasMore => nextCursor != null;

  TransactionList copyWith({
    List<Transaction>? items,
    String? Function()? nextCursor,
    bool? loadingMore,
    AppFailure? Function()? loadMoreError,
  }) => TransactionList(
    items: items ?? this.items,
    nextCursor: nextCursor == null ? this.nextCursor : nextCursor(),
    loadingMore: loadingMore ?? this.loadingMore,
    loadMoreError: loadMoreError == null ? this.loadMoreError : loadMoreError(),
  );
}

/// Task 11.2.3 (and 11.2.14): a cursor-paged list per filter.
class TransactionsNotifier extends AsyncNotifier<TransactionList> {
  TransactionsNotifier(this.filter);

  final TransactionFilter filter;

  TransactionRepository get _repo => ref.read(transactionRepositoryProvider);

  @override
  Future<TransactionList> build() async {
    ref.watch(currentUserIdProvider);
    final page = await ref
        .watch(transactionRepositoryProvider)
        .list(filter, limit: AppConstants.defaultPageSize);
    return TransactionList(
      items: page.items,
      nextCursor: page.pagination.hasMore ? page.pagination.nextCursor : null,
    );
  }

  /// Appends the next page; a failure is kept on the state, not thrown.
  /// After a failure only an explicit [retry] tries again, so scrolling
  /// while offline doesn't hammer the server.
  Future<void> loadMore({bool retry = false}) async {
    final current = state.value;
    if (current == null || !current.hasMore || current.loadingMore) return;
    if (current.loadMoreError != null && !retry) return;
    state = AsyncData(
      current.copyWith(loadingMore: true, loadMoreError: () => null),
    );
    try {
      final page = await _repo.list(
        filter,
        cursor: current.nextCursor,
        limit: AppConstants.defaultPageSize,
      );
      state = AsyncData(
        current.copyWith(
          items: [...current.items, ...page.items],
          nextCursor: () =>
              page.pagination.hasMore ? page.pagination.nextCursor : null,
          loadingMore: false,
          loadMoreError: () => null,
        ),
      );
    } on AppFailure catch (f) {
      state = AsyncData(
        current.copyWith(loadingMore: false, loadMoreError: () => f),
      );
    }
  }
}

final transactionsProvider = AsyncNotifierProvider.autoDispose
    .family<TransactionsNotifier, TransactionList, TransactionFilter>(
      TransactionsNotifier.new,
    );

final transactionProvider = FutureProvider.autoDispose
    .family<Transaction, String>((ref, id) {
      ref.watch(currentUserIdProvider);
      return ref.watch(transactionRepositoryProvider).get(id);
    });

/// Recording and correcting; refreshes transactions and balances after.
enum EntryOutcome { recorded, savedOffline }

class TransactionActions {
  TransactionActions(this._ref);

  final Ref _ref;

  TransactionRepository get _repo => _ref.read(transactionRepositoryProvider);

  void _refresh([String? id]) {
    _ref
      ..invalidate(transactionsProvider)
      ..invalidate(accountsProvider)
      ..invalidate(overviewProvider)
      ..invalidate(accountProvider);
    if (id != null) _ref.invalidate(transactionProvider(id));
  }

  /// Records income or an expense. Offline it's kept on the phone and
  /// synced later under the same [key] (Task 14.2.1).
  Future<EntryOutcome> create(
    NewTransaction input, {
    required String key,
  }) async {
    try {
      await _repo.create(input, key: key);
    } on AppFailure catch (e) {
      final userId = _ref.read(currentUserIdProvider);
      if (!isOffline(e) || userId == null) rethrow;
      await _ref
          .read(offlineStoreProvider)
          .saveTransaction(userId, input, operationId: key);
      return EntryOutcome.savedOffline;
    }
    _refresh();
    return EntryOutcome.recorded;
  }

  Future<String> transfer({
    required String fromAccountId,
    required String toAccountId,
    required int amountMinor,
    required String currency,
    required DateTime date,
    String? description,
    required String key,
  }) async {
    final id = await _repo.transfer(
      fromAccountId: fromAccountId,
      toAccountId: toAccountId,
      amountMinor: amountMinor,
      currency: currency,
      date: date,
      description: description,
      key: key,
    );
    _refresh();
    return id;
  }

  Future<void> reverse(String id, {String? reason}) async {
    await _repo.reverse(id, reason: reason);
    _refresh(id);
  }

  Future<Transaction> correct(
    String id,
    NewTransaction replacement, {
    String? reason,
  }) async {
    final t = await _repo.correct(id, replacement, reason: reason);
    _refresh(id);
    return t;
  }
}

final transactionActionsProvider = Provider<TransactionActions>(
  TransactionActions.new,
);
