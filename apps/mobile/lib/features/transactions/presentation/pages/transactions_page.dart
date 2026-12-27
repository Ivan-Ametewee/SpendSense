import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../domain/transaction.dart';
import '../../domain/transaction_filter.dart';
import '../providers/transaction_providers.dart';
import '../widgets/transaction_filter_bar.dart';
import '../widgets/transaction_tile.dart';

/// Task 11.2.4: recorded transactions, newest first, grouped by day;
/// 11.2.13: filtered by kind, account and dates.
class TransactionsPage extends ConsumerStatefulWidget {
  const TransactionsPage({super.key});

  @override
  ConsumerState<TransactionsPage> createState() => _TransactionsPageState();
}

class _TransactionsPageState extends ConsumerState<TransactionsPage> {
  TransactionFilter _filter = const TransactionFilter();

  @override
  Widget build(BuildContext context) {
    final list = ref.watch(transactionsProvider(_filter));
    final accounts = ref.watch(accountsProvider).value ?? const [];
    return Scaffold(
      appBar: AppBar(title: const Text('Transactions')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(RoutePaths.recordTransaction),
        icon: const Icon(Icons.add),
        label: const Text('Record'),
      ),
      body: Column(
        children: [
          TransactionFilterBar(
            filter: _filter,
            accounts: accounts,
            onChanged: (f) => setState(() => _filter = f),
          ),
          Expanded(
            child: AsyncStateView<TransactionList>(
              value: list,
              onRetry: () => ref.invalidate(transactionsProvider(_filter)),
              isEmpty: (l) => l.items.isEmpty,
              empty: _filter.isEmpty
                  ? const EmptyState(
                      icon: Icons.receipt_long_outlined,
                      message:
                          'No transactions yet. Record money in or out to see it here.',
                    )
                  : EmptyState(
                      icon: Icons.filter_alt_off_outlined,
                      message: 'Nothing matches these filters.',
                      actionLabel: 'Clear filters',
                      onAction: () =>
                          setState(() => _filter = const TransactionFilter()),
                    ),
              data: (l) => RefreshIndicator(
                onRefresh: () =>
                    ref.refresh(transactionsProvider(_filter).future),
                child: TransactionListView(filter: _filter, list: l),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The grouped list with paging; shared with filtered views.
class TransactionListView extends ConsumerWidget {
  const TransactionListView({
    super.key,
    required this.filter,
    required this.list,
  });

  final TransactionFilter filter;
  final TransactionList list;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final names = {
      for (final a in ref.watch(accountsProvider).value ?? const [])
        a.id: a.name,
    };
    String accountOf(Transaction t) {
      final from = names[t.accountId] ?? 'Account';
      final to = t.destinationAccountId;
      return to == null ? from : '$from → ${names[to] ?? 'Account'}';
    }

    final now = DateTime.now();
    final rows = <Widget>[];
    for (var i = 0; i < list.items.length; i++) {
      final t = list.items[i];
      if (i == 0 ||
          !DateFormatter.sameDay(
            t.transactionDate,
            list.items[i - 1].transactionDate,
          )) {
        rows.add(_DayHeader(DateFormatter.dayHeader(t.transactionDate, now)));
      }
      rows.add(
        TransactionTile(
          transaction: t,
          accountName: accountOf(t),
          onTap: () => context.push(RoutePaths.transaction(t.id)),
        ),
      );
    }
    final notifier = ref.read(transactionsProvider(filter).notifier);
    return NotificationListener<ScrollNotification>(
      onNotification: (n) {
        if (n.metrics.extentAfter < 400) notifier.loadMore();
        return false;
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: AppSpacing.xxxl * 2),
        children: [
          ...rows,
          _Footer(list: list, onRetry: () => notifier.loadMore(retry: true)),
        ],
      ),
    );
  }
}

class _DayHeader extends StatelessWidget {
  const _DayHeader(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      header: true,
      child: Padding(
        padding: AppSpacing.screen.copyWith(
          top: AppSpacing.lg,
          bottom: AppSpacing.xs,
        ),
        child: Text(
          label,
          style: Theme.of(context).textTheme.titleSmall?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ),
    );
  }
}

/// Task 11.2.14: more-loading spinner, a retry for a failed page.
class _Footer extends StatelessWidget {
  const _Footer({required this.list, required this.onRetry});

  final TransactionList list;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final Widget child;
    if (list.loadingMore) {
      child = const CircularProgressIndicator(semanticsLabel: 'Loading more');
    } else if (list.loadMoreError != null) {
      child = Column(
        children: [
          Text(list.loadMoreError!.message, textAlign: TextAlign.center),
          TextButton(onPressed: onRetry, child: const Text('Try again')),
        ],
      );
    } else if (list.hasMore) {
      child = TextButton(onPressed: onRetry, child: const Text('Load more'));
    } else {
      return const SizedBox.shrink();
    }
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Center(child: child),
    );
  }
}
