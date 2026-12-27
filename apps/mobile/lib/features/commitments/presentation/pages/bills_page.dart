import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/commitment.dart';
import '../providers/commitment_providers.dart';
import '../widgets/pay_bill_sheet.dart';

/// Task 11.5.3: bills to pay soon, and every commitment.
class BillsPage extends StatelessWidget {
  const BillsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Bills'),
          bottom: const TabBar(
            tabs: [
              Tab(text: 'Upcoming'),
              Tab(text: 'All bills'),
            ],
          ),
        ),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: () => context.push(RoutePaths.newCommitment),
          icon: const Icon(Icons.add),
          label: const Text('Add bill'),
        ),
        body: const TabBarView(children: [_Upcoming(), _AllBills()]),
      ),
    );
  }
}

const _listPadding = EdgeInsets.only(
  top: AppSpacing.sm,
  bottom: AppSpacing.xxxl * 2,
);

class _Upcoming extends ConsumerWidget {
  const _Upcoming();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AsyncStateView<List<BillDue>>(
      value: ref.watch(billsDueProvider),
      onRetry: () => ref.invalidate(billsDueProvider),
      isEmpty: (l) => l.isEmpty,
      empty: const EmptyState(
        icon: Icons.event_note_outlined,
        message:
            'No bills due. Add rent, school fees or anything you pay '
            'regularly, and they show up here when due.',
      ),
      data: (l) => RefreshIndicator(
        onRefresh: () => ref.refresh(billsDueProvider.future),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: _listPadding,
          children: [
            for (final b in l)
              _BillTile(bill: b, onTap: () => showPayBillSheet(context, b)),
          ],
        ),
      ),
    );
  }
}

class _BillTile extends StatelessWidget {
  const _BillTile({required this.bill, required this.onTap});

  final BillDue bill;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final now = DateTime.now();
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        backgroundColor: theme.colorScheme.surfaceContainerHighest,
        foregroundColor: theme.colorScheme.onSurfaceVariant,
        child: const Icon(Icons.receipt_outlined),
      ),
      title: Text(bill.name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: AppSpacing.xs),
        child: Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.xs,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(DateFormatter.due(bill.dueDate, now)),
            if (bill.isOverdue(now))
              const DataKindChip(DataKind.expected, label: 'Overdue'),
          ],
        ),
      ),
      trailing: MoneyText(bill.amount, style: theme.textTheme.titleMedium),
    );
  }
}

class _AllBills extends ConsumerWidget {
  const _AllBills();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AsyncStateView<List<Commitment>>(
      value: ref.watch(commitmentsProvider),
      onRetry: () => ref.invalidate(commitmentsProvider),
      isEmpty: (l) => l.isEmpty,
      empty: const EmptyState(
        icon: Icons.event_repeat_outlined,
        message: 'No bills yet. Add what you pay regularly.',
      ),
      data: (l) => RefreshIndicator(
        onRefresh: () => ref.refresh(commitmentsProvider.future),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: _listPadding,
          children: [for (final c in l) _CommitmentTile(commitment: c)],
        ),
      ),
    );
  }
}

class _CommitmentTile extends StatelessWidget {
  const _CommitmentTile({required this.commitment});

  final Commitment commitment;

  @override
  Widget build(BuildContext context) {
    final c = commitment;
    final theme = Theme.of(context);
    final active = c.status == CommitmentStatus.active;
    final details = [
      c.recurrence.label,
      if (active) DateFormatter.due(c.nextDueDate, DateTime.now()),
      if (!active) c.status.label,
      if (c.isMandatory) 'Essential',
    ].join(' · ');
    return ListTile(
      leading: CircleAvatar(
        backgroundColor: theme.colorScheme.surfaceContainerHighest,
        foregroundColor: theme.colorScheme.onSurfaceVariant,
        child: Icon(
          c.recurrence == Recurrence.oneTime
              ? Icons.event_outlined
              : Icons.event_repeat_outlined,
        ),
      ),
      title: Text(c.name, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(details),
      trailing: MoneyText(c.amount, style: theme.textTheme.titleMedium),
    );
  }
}
