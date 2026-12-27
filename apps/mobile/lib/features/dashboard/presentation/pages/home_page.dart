import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../commitments/presentation/providers/commitment_providers.dart';
import '../../../commitments/presentation/widgets/pay_bill_sheet.dart';
import '../../../transactions/domain/transaction_filter.dart';
import '../../../transactions/presentation/providers/transaction_providers.dart';
import '../../../transactions/presentation/widgets/transaction_tile.dart';
import '../../domain/financial_overview.dart';
import '../providers/dashboard_providers.dart';
import '../widgets/dashboard_cards.dart';

/// Task 12.1.1: where you stand, at a glance. Every figure comes from
/// the server's financial overview (12.1.8).
class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final overview = ref.watch(overviewProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Home')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(RoutePaths.recordTransaction),
        icon: const Icon(Icons.add),
        label: const Text('Record'),
      ),
      body: AsyncStateView<FinancialOverview>(
        value: overview,
        // 12.1.9: the cards' shape while loading.
        loading: const _DashboardSkeleton(),
        // 12.1.10: AsyncStateView's error state, with retry.
        onRetry: () => ref.invalidate(overviewProvider),
        data: (o) => RefreshIndicator(
          onRefresh: () async {
            ref
              ..invalidate(accountsProvider)
              ..invalidate(billsDueProvider)
              ..invalidate(transactionsProvider);
            await ref.read(overviewProvider.future);
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: AppSpacing.screen.copyWith(
              top: AppSpacing.lg,
              bottom: AppSpacing.xxxl * 2,
            ),
            children: [
              BalanceCard(overview: o),
              const SizedBox(height: AppSpacing.md),
              MonthCard(overview: o),
              const SizedBox(height: AppSpacing.md),
              const _UpcomingBills(),
              const SizedBox(height: AppSpacing.md),
              const _RecentTransactions(),
            ],
          ),
        ),
      ),
    );
  }
}

class _DashboardSkeleton extends StatelessWidget {
  const _DashboardSkeleton();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: AppSpacing.screen.copyWith(top: AppSpacing.lg),
      children: const [
        SkeletonBox(height: 180),
        SizedBox(height: AppSpacing.md),
        SkeletonBox(height: 88),
        SizedBox(height: AppSpacing.md),
        SkeletonBox(height: 160),
      ],
    );
  }
}

/// Task 12.1.5: the next few bills.
class _UpcomingBills extends ConsumerWidget {
  const _UpcomingBills();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bills = ref.watch(billsDueProvider);
    final now = DateTime.now();
    return DashboardCard(
      title: 'Upcoming bills',
      onSeeAll: () => context.go(RoutePaths.bills),
      child: switch (bills) {
        AsyncData(:final value) when value.isEmpty => const _Note(
          'No bills due. Add rent or fees under More > Bills.',
        ),
        AsyncData(:final value) => Column(
          children: [
            for (final b in value.take(3))
              ListTile(
                onTap: () => showPayBillSheet(context, b),
                title: Text(
                  b.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                subtitle: Text(DateFormatter.due(b.dueDate, now)),
                trailing: MoneyText(b.amount),
              ),
          ],
        ),
        AsyncError() => const _Note("Bills couldn't load. Pull to refresh."),
        _ => const Padding(
          padding: EdgeInsets.all(AppSpacing.lg),
          child: SkeletonBox(),
        ),
      },
    );
  }
}

/// Task 12.1.6: the latest few transactions.
class _RecentTransactions extends ConsumerWidget {
  const _RecentTransactions();

  static const _all = TransactionFilter();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(transactionsProvider(_all));
    final names = <String, String>{
      for (final a in ref.watch(accountsProvider).value ?? const [])
        a.id: a.name,
    };
    return DashboardCard(
      title: 'Recent transactions',
      onSeeAll: () => context.go(RoutePaths.transactions),
      child: switch (list) {
        AsyncData(:final value) when value.items.isEmpty => const _Note(
          'Nothing recorded yet. Tap Record to add money in or out.',
        ),
        AsyncData(:final value) => Column(
          children: [
            for (final t in value.items.take(5))
              TransactionTile(
                transaction: t,
                accountName: accountLabel(t, names),
                onTap: () => context.push(RoutePaths.transaction(t.id)),
              ),
          ],
        ),
        AsyncError() => const _Note(
          "Transactions couldn't load. Pull to refresh.",
        ),
        _ => const Padding(
          padding: EdgeInsets.all(AppSpacing.lg),
          child: SkeletonBox(),
        ),
      },
    );
  }
}

class _Note extends StatelessWidget {
  const _Note(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.sm,
        AppSpacing.lg,
        AppSpacing.sm,
      ),
      child: Text(text, style: Theme.of(context).textTheme.bodyMedium),
    );
  }
}
