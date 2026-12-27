import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../../shared/models/api_response.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../transactions/presentation/providers/transaction_providers.dart';
import '../../../dashboard/presentation/providers/dashboard_providers.dart';
import '../../data/commitment_repository.dart';
import '../../domain/commitment.dart';

final commitmentRepositoryProvider = Provider<CommitmentRepository>(
  (ref) => ApiCommitmentRepository(ref.watch(apiClientProvider)),
);

/// The user's commitments, next due first.
final commitmentsProvider = FutureProvider.autoDispose<List<Commitment>>((ref) {
  ref.watch(currentUserIdProvider);
  final repo = ref.watch(commitmentRepositoryProvider);
  return fetchAll((cursor) => repo.list(cursor: cursor, limit: 100));
});

/// Bills still to pay (the next 90 days, and any overdue), soonest first.
final billsDueProvider = FutureProvider.autoDispose<List<BillDue>>((ref) async {
  ref.watch(currentUserIdProvider);
  final repo = ref.watch(commitmentRepositoryProvider);
  final all = await fetchAll(
    (cursor) => repo.listDue(cursor: cursor, limit: 100),
  );
  return all.where((b) => b.isExpense).toList();
});

/// Adding commitments and paying bills.
class CommitmentActions {
  CommitmentActions(this._ref);

  final Ref _ref;

  CommitmentRepository get _repo => _ref.read(commitmentRepositoryProvider);

  /// Task 11.5.6.
  Future<void> create({
    required String name,
    required int amountMinor,
    required String currency,
    required Recurrence recurrence,
    required DateTime firstDueDate,
    required bool isMandatory,
  }) async {
    await _repo.create(
      name: name,
      amountMinor: amountMinor,
      currency: currency,
      recurrence: recurrence,
      firstDueDate: firstDueDate,
      isMandatory: isMandatory,
    );
    _ref
      ..invalidate(commitmentsProvider)
      ..invalidate(billsDueProvider)
      ..invalidate(overviewProvider);
  }

  /// Task 11.5.8: the payment is recorded as an expense.
  Future<void> pay(
    String eventId, {
    required String accountId,
    int? amountMinor,
    DateTime? paidAt,
    String? categoryId,
    required String key,
  }) async {
    await _repo.pay(
      eventId,
      accountId: accountId,
      amountMinor: amountMinor,
      paidAt: paidAt,
      categoryId: categoryId,
      key: key,
    );
    _ref
      ..invalidate(billsDueProvider)
      ..invalidate(commitmentsProvider)
      ..invalidate(transactionsProvider)
      ..invalidate(accountsProvider)
      ..invalidate(overviewProvider)
      ..invalidate(accountProvider);
  }
}

final commitmentActionsProvider = Provider<CommitmentActions>(
  CommitmentActions.new,
);
