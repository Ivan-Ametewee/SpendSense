import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/expected_income.dart';
import '../providers/income_providers.dart';
import '../widgets/receive_income_sheet.dart';

/// Task 11.4.3: income still to come, soonest first.
class ExpectedIncomePage extends ConsumerWidget {
  const ExpectedIncomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(openIncomeProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Expected income')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(RoutePaths.newExpectedIncome),
        icon: const Icon(Icons.add),
        label: const Text('Add expected income'),
      ),
      body: AsyncStateView<List<ExpectedIncome>>(
        value: items,
        onRetry: () => ref.invalidate(openIncomeProvider),
        isEmpty: (l) => l.isEmpty,
        empty: const EmptyState(
          icon: Icons.event_available_outlined,
          message:
              'Nothing expected yet. Add pay, a client payment or money '
              'from family you know is coming.',
        ),
        data: (l) => RefreshIndicator(
          onRefresh: () => ref.refresh(openIncomeProvider.future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.only(
              top: AppSpacing.sm,
              bottom: AppSpacing.xxxl * 2,
            ),
            children: [
              for (final e in l)
                _IncomeTile(
                  income: e,
                  onTap: () => showReceiveIncomeSheet(context, e),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _IncomeTile extends StatelessWidget {
  const _IncomeTile({required this.income, required this.onTap});

  final ExpectedIncome income;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final e = income;
    final theme = Theme.of(context);
    final late = e.isLate(DateTime.now());
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        backgroundColor: theme.colorScheme.surfaceContainerHighest,
        foregroundColor: theme.colorScheme.onSurfaceVariant,
        child: const Icon(Icons.south_west),
      ),
      title: Text(e.title, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: AppSpacing.xs),
        child: Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.xs,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(dueText(e.expectedDate, DateTime.now())),
            DataKindChip(
              DataKind.expected,
              label: late ? 'Late' : e.status.label,
            ),
            Text(e.confidence.label),
          ],
        ),
      ),
      trailing: MoneyText(e.amount, style: theme.textTheme.titleMedium),
    );
  }
}

/// "Due today", "Due tomorrow", "Due Mon 5 Jan", "Was due Fri 26 Dec".
String dueText(DateTime day, DateTime now) {
  final today = DateTime(now.year, now.month, now.day);
  final d = DateTime(day.year, day.month, day.day);
  final diff = d.difference(today).inDays;
  if (diff == 0) return 'Due today';
  if (diff == 1) return 'Due tomorrow';
  if (diff == -1) return 'Was due yesterday';
  final label = DateFormatter.dayHeader(d, now);
  return diff < 0 ? 'Was due $label' : 'Due $label';
}
