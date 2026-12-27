import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/account.dart';
import '../providers/account_providers.dart';

/// Task 11.1.8: one account, its server balance, and archive/restore.
class AccountDetailsPage extends ConsumerWidget {
  const AccountDetailsPage({super.key, required this.accountId});

  final String accountId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider(accountId));
    return Scaffold(
      appBar: AppBar(
        title: Text(account.value?.name ?? 'Account'),
        actions: [
          if (account.hasValue)
            IconButton(
              tooltip: 'Edit account',
              icon: const Icon(Icons.edit_outlined),
              onPressed: () => context.push(RoutePaths.editAccount(accountId)),
            ),
        ],
      ),
      body: AsyncStateView<Account>(
        value: account,
        onRetry: () => ref.invalidate(accountProvider(accountId)),
        data: (a) => RefreshIndicator(
          onRefresh: () => ref.refresh(accountProvider(accountId).future),
          child: _Details(account: a),
        ),
      ),
    );
  }
}

class _Details extends ConsumerStatefulWidget {
  const _Details({required this.account});

  final Account account;

  @override
  ConsumerState<_Details> createState() => _DetailsState();
}

class _DetailsState extends ConsumerState<_Details> {
  bool _busy = false;

  Future<void> _setActive(bool active) async {
    final messenger = ScaffoldMessenger.of(context);
    if (!active) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Archive this account?'),
          content: const Text(
            'It moves to Archived. Its past transactions stay in your '
            'records, and you can restore it any time.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Archive'),
            ),
          ],
        ),
      );
      if (ok != true) return;
    }
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(accountActionsProvider)
          .update(widget.account.id, isActive: active);
      messenger.showSnackBar(
        SnackBar(
          content: Text(active ? 'Account restored' : 'Account archived'),
        ),
      );
    } on AppFailure catch (f) {
      messenger.showSnackBar(SnackBar(content: Text(f.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.account;
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: AppSpacing.screen.copyWith(
        top: AppSpacing.lg,
        bottom: AppSpacing.xl,
      ),
      children: [
        Text('Balance', style: theme.textTheme.labelMedium),
        const SizedBox(height: AppSpacing.xs),
        if (a.balance != null)
          MoneyText(a.balance!, style: theme.textTheme.displaySmall),
        const SizedBox(height: AppSpacing.xs),
        Text('From your recorded transactions.', style: muted),
        const SizedBox(height: AppSpacing.xl),
        _Row(label: 'Type', value: Text(a.type.label)),
        _Row(label: 'Currency', value: Text(a.currency)),
        _Row(label: 'Opening balance', value: MoneyText(a.openingBalance)),
        _Row(label: 'Status', value: Text(a.isActive ? 'Active' : 'Archived')),
        const SizedBox(height: AppSpacing.xl),
        if (a.isActive)
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              foregroundColor: theme.colorScheme.error,
              side: BorderSide(color: theme.colorScheme.error),
            ),
            onPressed: _busy ? null : () => _setActive(false),
            icon: const Icon(Icons.archive_outlined),
            label: const Text('Archive account'),
          )
        else
          OutlinedButton.icon(
            onPressed: _busy ? null : () => _setActive(true),
            icon: const Icon(Icons.unarchive_outlined),
            label: const Text('Restore account'),
          ),
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.label, required this.value});

  final String label;
  final Widget value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          Flexible(child: value),
        ],
      ),
    );
  }
}
