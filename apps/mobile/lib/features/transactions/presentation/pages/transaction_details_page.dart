import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../domain/transaction.dart';
import '../providers/transaction_providers.dart';
import '../widgets/transaction_change_actions.dart';
import '../widgets/transaction_tile.dart';

/// Task 11.2.5: one transaction as the server recorded it.
class TransactionDetailsPage extends ConsumerWidget {
  const TransactionDetailsPage({super.key, required this.transactionId});

  final String transactionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(transactionProvider(transactionId));
    return Scaffold(
      appBar: AppBar(title: const Text('Transaction')),
      body: AsyncStateView<Transaction>(
        value: t,
        onRetry: () => ref.invalidate(transactionProvider(transactionId)),
        data: (t) => _Details(transaction: t),
      ),
    );
  }
}

class _Details extends ConsumerWidget {
  const _Details({required this.transaction});

  final Transaction transaction;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = transaction;
    final theme = Theme.of(context);
    final names = {
      for (final a in ref.watch(accountsProvider).value ?? const [])
        a.id: a.name,
    };
    final status = t.isReversed
        ? 'Reversed'
        : t.isReversal
        ? 'Reversal'
        : t.status == TransactionStatus.draft
        ? 'Draft'
        : 'Recorded';
    return ListView(
      padding: AppSpacing.screen.copyWith(
        top: AppSpacing.lg,
        bottom: AppSpacing.xl,
      ),
      children: [
        Text(t.title, style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.xs),
        MoneyText(t.amount, tone: t.tone, style: theme.textTheme.displaySmall),
        const SizedBox(height: AppSpacing.xl),
        _Row('Type', t.typeLabel),
        _Row('Status', status),
        _Row(
          'Date',
          '${DateFormatter.date(t.transactionDate)}, '
              '${DateFormatter.time(t.transactionDate)}',
        ),
        if (t.destinationAccountId == null)
          _Row('Account', names[t.accountId] ?? '…')
        else ...[
          _Row('From', names[t.accountId] ?? '…'),
          _Row('To', names[t.destinationAccountId] ?? '…'),
        ],
        if (t.description?.trim().isNotEmpty ?? false)
          _Row('Note', t.description!.trim()),
        const SizedBox(height: AppSpacing.lg),
        if (t.reversedById != null)
          _Link(
            text: 'This was reversed. See the reversal',
            onTap: () => context.push(RoutePaths.transaction(t.reversedById!)),
          ),
        if (t.reversalOfId != null)
          _Link(
            text: 'This cancels an earlier transaction. See it',
            onTap: () => context.push(RoutePaths.transaction(t.reversalOfId!)),
          ),
        if (TransactionChangeActions.canChange(t)) ...[
          const SizedBox(height: AppSpacing.xl),
          TransactionChangeActions(transaction: t),
        ],
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: theme.textTheme.bodyLarge,
            ),
          ),
        ],
      ),
    );
  }
}

class _Link extends StatelessWidget {
  const _Link({required this.text, required this.onTap});

  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: TextButton.icon(
        onPressed: onTap,
        icon: const Icon(Icons.link),
        label: Text(text),
      ),
    );
  }
}
