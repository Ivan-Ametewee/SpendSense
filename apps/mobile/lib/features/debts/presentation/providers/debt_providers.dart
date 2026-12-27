import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../transactions/presentation/providers/transaction_providers.dart';
import '../../../dashboard/presentation/providers/dashboard_providers.dart';
import '../../data/debt_repository.dart';
import '../../domain/debt.dart';

final debtRepositoryProvider = Provider<DebtRepository>(
  (ref) => ApiDebtRepository(ref.watch(apiClientProvider)),
);

final debtsProvider = FutureProvider.autoDispose<List<Debt>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(debtRepositoryProvider).list();
});

/// Task 11.6.9: recording debts and repayments.
class DebtActions {
  DebtActions(this._ref);

  final Ref _ref;

  DebtRepository get _repo => _ref.read(debtRepositoryProvider);

  void _refresh({required bool moneyMoved}) {
    _ref.invalidate(debtsProvider);
    if (moneyMoved) {
      _ref
        ..invalidate(transactionsProvider)
        ..invalidate(accountsProvider)
        ..invalidate(overviewProvider)
        ..invalidate(accountProvider);
    }
  }

  Future<void> create({
    required String name,
    required DebtKind kind,
    required int principalMinor,
    required String currency,
    DateTime? dueDate,
    String? accountId,
  }) async {
    await _repo.create(
      name: name,
      kind: kind,
      principalMinor: principalMinor,
      currency: currency,
      dueDate: dueDate,
      accountId: accountId,
    );
    _refresh(moneyMoved: accountId != null);
  }

  Future<void> pay(
    String debtId, {
    required int amountMinor,
    required String currency,
    required String accountId,
    DateTime? at,
    required String key,
  }) async {
    await _repo.pay(
      debtId,
      amountMinor: amountMinor,
      currency: currency,
      accountId: accountId,
      at: at,
      key: key,
    );
    _refresh(moneyMoved: true);
  }
}

final debtActionsProvider = Provider<DebtActions>(DebtActions.new);
