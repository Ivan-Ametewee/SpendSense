import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../transactions/presentation/providers/transaction_providers.dart';
import '../../data/expected_income_repository.dart';
import '../../domain/expected_income.dart';

final expectedIncomeRepositoryProvider = Provider<ExpectedIncomeRepository>(
  (ref) => ApiExpectedIncomeRepository(ref.watch(apiClientProvider)),
);

/// Open expected income, soonest first. A person has a handful of these,
/// so every page is fetched (bounded, in case of a server bug).
final openIncomeProvider = FutureProvider.autoDispose<List<ExpectedIncome>>((
  ref,
) async {
  ref.watch(currentUserIdProvider);
  final repo = ref.watch(expectedIncomeRepositoryProvider);
  final items = <ExpectedIncome>[];
  String? cursor;
  for (var i = 0; i < 10; i++) {
    final page = await repo.listOpen(cursor: cursor, limit: 100);
    items.addAll(page.items);
    cursor = page.pagination.nextCursor;
    if (!page.pagination.hasMore || cursor == null) break;
  }
  return items;
});

/// Adding, receiving and cancelling expected income.
class ExpectedIncomeActions {
  ExpectedIncomeActions(this._ref);

  final Ref _ref;

  ExpectedIncomeRepository get _repo =>
      _ref.read(expectedIncomeRepositoryProvider);

  Future<void> create({
    required int amountMinor,
    required String currency,
    required DateTime expectedDate,
    required IncomeConfidence confidence,
    String? notes,
  }) async {
    await _repo.create(
      amountMinor: amountMinor,
      currency: currency,
      expectedDate: expectedDate,
      confidence: confidence,
      notes: notes,
    );
    _ref.invalidate(openIncomeProvider);
  }

  /// Task 11.4.6: the money arrived; balances change.
  Future<void> receive(
    String id, {
    required String accountId,
    int? receivedMinor,
    DateTime? receivedAt,
    String? categoryId,
    required String key,
  }) async {
    await _repo.receive(
      id,
      accountId: accountId,
      receivedMinor: receivedMinor,
      receivedAt: receivedAt,
      categoryId: categoryId,
      key: key,
    );
    _ref
      ..invalidate(openIncomeProvider)
      ..invalidate(transactionsProvider)
      ..invalidate(accountsProvider)
      ..invalidate(accountProvider);
  }

  Future<void> cancel(String id) async {
    await _repo.cancel(id);
    _ref.invalidate(openIncomeProvider);
  }
}

final expectedIncomeActionsProvider = Provider<ExpectedIncomeActions>(
  ExpectedIncomeActions.new,
);
