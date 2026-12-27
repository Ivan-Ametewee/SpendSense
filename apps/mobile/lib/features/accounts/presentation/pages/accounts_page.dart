import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/account.dart';
import '../providers/account_providers.dart';
import '../widgets/account_tile.dart';

/// Task 11.1.4: the user's accounts with their balances.
class AccountsPage extends ConsumerWidget {
  const AccountsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final accounts = ref.watch(accountsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Accounts')),
      body: AsyncStateView<List<Account>>(
        value: accounts,
        onRetry: () => ref.invalidate(accountsProvider),
        isEmpty: (list) => list.isEmpty,
        empty: const EmptyState(
          icon: Icons.account_balance_wallet_outlined,
          message:
              'No accounts yet. Add your cash, bank or Mobile Money account.',
        ),
        data: (list) => RefreshIndicator(
          onRefresh: () => ref.refresh(accountsProvider.future),
          child: _AccountList(accounts: list),
        ),
      ),
    );
  }
}

class _AccountList extends StatelessWidget {
  const _AccountList({required this.accounts});

  final List<Account> accounts;

  @override
  Widget build(BuildContext context) {
    final active = accounts.where((a) => a.isActive).toList();
    final archived = accounts.where((a) => !a.isActive).toList();
    final text = Theme.of(context).textTheme;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      children: [
        for (final a in active) AccountTile(account: a),
        if (archived.isNotEmpty) ...[
          Padding(
            padding: AppSpacing.screen.copyWith(
              top: AppSpacing.xl,
              bottom: AppSpacing.sm,
            ),
            child: Text('Archived', style: text.titleSmall),
          ),
          for (final a in archived) AccountTile(account: a),
        ],
        Padding(
          padding: AppSpacing.screen.copyWith(top: AppSpacing.lg),
          child: Text(
            'Balances come from your recorded transactions.',
            style: text.bodySmall?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      ],
    );
  }
}
