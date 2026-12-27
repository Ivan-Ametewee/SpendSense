import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../transactions/presentation/providers/transaction_providers.dart';
import '../../../dashboard/presentation/providers/dashboard_providers.dart';
import '../../data/savings_repository.dart';
import '../../domain/savings_goal.dart';

final savingsRepositoryProvider = Provider<SavingsRepository>(
  (ref) => ApiSavingsRepository(ref.watch(apiClientProvider)),
);

final savingsGoalsProvider = FutureProvider.autoDispose<List<SavingsGoal>>((
  ref,
) {
  ref.watch(currentUserIdProvider);
  return ref.watch(savingsRepositoryProvider).list();
});

/// Task 11.6.4: creating goals and saving towards them.
class SavingsActions {
  SavingsActions(this._ref);

  final Ref _ref;

  SavingsRepository get _repo => _ref.read(savingsRepositoryProvider);

  Future<void> create({
    required String name,
    required int targetMinor,
    required String currency,
    DateTime? targetDate,
  }) async {
    await _repo.create(
      name: name,
      targetMinor: targetMinor,
      currency: currency,
      targetDate: targetDate,
    );
    _ref.invalidate(savingsGoalsProvider);
  }

  Future<void> contribute(
    String goalId, {
    required int amountMinor,
    required String currency,
    required String fromAccountId,
    required String toAccountId,
    DateTime? at,
    required String key,
  }) async {
    await _repo.contribute(
      goalId,
      amountMinor: amountMinor,
      currency: currency,
      fromAccountId: fromAccountId,
      toAccountId: toAccountId,
      at: at,
      key: key,
    );
    _ref
      ..invalidate(savingsGoalsProvider)
      ..invalidate(transactionsProvider)
      ..invalidate(accountsProvider)
      ..invalidate(overviewProvider)
      ..invalidate(accountProvider);
  }
}

final savingsActionsProvider = Provider<SavingsActions>(SavingsActions.new);
