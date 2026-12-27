import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/domain/account.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../domain/transaction.dart';
import '../providers/transaction_providers.dart';
import '../widgets/transaction_entry_form.dart';

export '../widgets/transaction_entry_form.dart' show EntryKind;

/// Record an expense, income or transfer; or, with [correctingId],
/// correct that transaction (11.2.15).
class RecordTransactionPage extends ConsumerWidget {
  const RecordTransactionPage({
    super.key,
    this.kind = EntryKind.expense,
    this.correctingId,
  });

  final EntryKind kind;
  final String? correctingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final accounts = ref.watch(accountsProvider);
    final id = correctingId;
    return Scaffold(
      appBar: AppBar(title: Text(id == null ? 'Record' : 'Correct')),
      body: AsyncStateView<List<Account>>(
        value: accounts,
        onRetry: () => ref.invalidate(accountsProvider),
        isEmpty: (l) => !l.any((a) => a.isActive),
        empty: EmptyState(
          icon: Icons.account_balance_wallet_outlined,
          message: 'Add an account first, so we know where the money is.',
          actionLabel: 'Add account',
          onAction: () => context.push(RoutePaths.newAccount),
        ),
        data: (l) {
          final active = l.where((a) => a.isActive).toList();
          if (id == null) {
            return TransactionEntryForm(initialKind: kind, accounts: active);
          }
          return AsyncStateView<Transaction>(
            value: ref.watch(transactionProvider(id)),
            onRetry: () => ref.invalidate(transactionProvider(id)),
            data: (t) => TransactionEntryForm(
              initialKind: kind,
              accounts: active,
              correcting: t,
            ),
          );
        },
      ),
    );
  }
}
