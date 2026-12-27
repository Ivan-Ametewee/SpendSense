import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/savings_goal.dart';
import '../providers/savings_providers.dart';
import '../widgets/contribute_sheet.dart';

/// Task 11.6.2: goals and how far along each is.
class SavingsGoalsPage extends ConsumerWidget {
  const SavingsGoalsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Savings goals')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(RoutePaths.newSavingsGoal),
        icon: const Icon(Icons.add),
        label: const Text('Add goal'),
      ),
      body: AsyncStateView<List<SavingsGoal>>(
        value: ref.watch(savingsGoalsProvider),
        onRetry: () => ref.invalidate(savingsGoalsProvider),
        isEmpty: (l) => l.isEmpty,
        empty: const EmptyState(
          icon: Icons.savings_outlined,
          message:
              'No goals yet. Saving for school fees, a phone or a rainy '
              'day? Add a goal and track it here.',
        ),
        data: (l) => RefreshIndicator(
          onRefresh: () => ref.refresh(savingsGoalsProvider.future),
          child: ListView.separated(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: AppSpacing.screen.copyWith(
              top: AppSpacing.lg,
              bottom: AppSpacing.xxxl * 2,
            ),
            itemCount: l.length,
            separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
            itemBuilder: (context, i) => _GoalCard(
              goal: l[i],
              onTap: () => showContributeSheet(context, l[i]),
            ),
          ),
        ),
      ),
    );
  }
}

class _GoalCard extends StatelessWidget {
  const _GoalCard({required this.goal, required this.onTap});

  final SavingsGoal goal;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final g = goal;
    final theme = Theme.of(context);
    final date = g.targetDate;
    return Card(
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(g.name, style: theme.textTheme.titleMedium),
              if (date != null)
                Text(
                  'By ${DateFormatter.date(date)}',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              const SizedBox(height: AppSpacing.md),
              Wrap(
                crossAxisAlignment: WrapCrossAlignment.end,
                spacing: AppSpacing.xs,
                children: [
                  MoneyText(g.saved, style: theme.textTheme.headlineSmall),
                  Text(
                    'of ${MoneyFormatter.format(g.target)}',
                    style: theme.textTheme.bodyMedium,
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              Semantics(
                label: '${g.percent} percent saved',
                child: LinearProgressIndicator(
                  value: g.percent / 100,
                  minHeight: AppSpacing.sm,
                  borderRadius: BorderRadius.circular(AppRadius.full),
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                g.achieved
                    ? 'Goal reached'
                    : '${g.percent}% · ${MoneyFormatter.format(g.remaining)} to go',
                style: theme.textTheme.bodyMedium,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
