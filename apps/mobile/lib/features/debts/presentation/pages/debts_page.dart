import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/debt.dart';
import '../providers/debt_providers.dart';
import '../widgets/repay_debt_sheet.dart';

/// Task 11.6.6: what you owe, what you're owed, and what's settled.
class DebtsPage extends ConsumerWidget {
  const DebtsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Debts')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(RoutePaths.newDebt),
        icon: const Icon(Icons.add),
        label: const Text('Add debt'),
      ),
      body: AsyncStateView<List<Debt>>(
        value: ref.watch(debtsProvider),
        onRetry: () => ref.invalidate(debtsProvider),
        isEmpty: (l) => l.isEmpty,
        empty: const EmptyState(
          icon: Icons.handshake_outlined,
          message:
              'No debts recorded. Add a loan you are paying back, or money '
              'someone owes you.',
        ),
        data: (l) {
          final owe = l.where((d) => d.isOpen && d.kind == DebtKind.owed);
          final owed = l.where((d) => d.isOpen && d.kind == DebtKind.lent);
          final closed = l.where((d) => !d.isOpen);
          return RefreshIndicator(
            onRefresh: () => ref.refresh(debtsProvider.future),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.only(bottom: AppSpacing.xxxl * 2),
              children: [
                ..._section(context, 'You owe', owe),
                ..._section(context, 'Owed to you', owed),
                ..._section(context, 'Settled', closed),
              ],
            ),
          );
        },
      ),
    );
  }

  List<Widget> _section(
    BuildContext context,
    String title,
    Iterable<Debt> debts,
  ) {
    if (debts.isEmpty) return const [];
    final theme = Theme.of(context);
    return [
      Semantics(
        header: true,
        child: Padding(
          padding: AppSpacing.screen.copyWith(
            top: AppSpacing.lg,
            bottom: AppSpacing.xs,
          ),
          child: Text(
            title,
            style: theme.textTheme.titleSmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      ),
      for (final d in debts)
        _DebtTile(
          debt: d,
          onTap: d.isOpen ? () => showRepayDebtSheet(context, d) : null,
        ),
    ];
  }
}

class _DebtTile extends StatelessWidget {
  const _DebtTile({required this.debt, this.onTap});

  final Debt debt;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final d = debt;
    final theme = Theme.of(context);
    final due = d.dueDate;
    final details = [
      if (d.isOpen) 'of ${MoneyFormatter.format(d.principal)}',
      if (!d.isOpen) d.status == 'CANCELLED' ? 'Cancelled' : 'Paid off',
      if (d.isOpen && due != null) DateFormatter.due(due, DateTime.now()),
    ].join(' · ');
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        backgroundColor: theme.colorScheme.surfaceContainerHighest,
        foregroundColor: theme.colorScheme.onSurfaceVariant,
        child: Icon(
          d.kind == DebtKind.owed ? Icons.north_east : Icons.south_west,
        ),
      ),
      title: Text(d.name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(details),
      trailing: MoneyText(
        d.isOpen ? d.outstanding : d.principal,
        style: theme.textTheme.titleMedium,
      ),
    );
  }
}
