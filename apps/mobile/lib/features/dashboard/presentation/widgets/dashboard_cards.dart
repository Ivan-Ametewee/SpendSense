import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../domain/financial_overview.dart';

/// A titled card section with an optional "See all".
class DashboardCard extends StatelessWidget {
  const DashboardCard({
    super.key,
    required this.title,
    required this.child,
    this.onSeeAll,
  });

  final String title;
  final Widget child;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
              child: Row(
                children: [
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        title,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                  ),
                  if (onSeeAll != null)
                    TextButton(
                      onPressed: onSeeAll,
                      child: const Text('See all'),
                    ),
                ],
              ),
            ),
            child,
          ],
        ),
      ),
    );
  }
}

/// Task 12.1.2: what's yours to spend, and what's in your accounts.
class BalanceCard extends StatelessWidget {
  const BalanceCard({super.key, required this.overview});

  final FinancialOverview overview;

  @override
  Widget build(BuildContext context) {
    final o = overview;
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Available to spend', style: muted),
            const SizedBox(height: AppSpacing.xs),
            MoneyText(o.available, style: theme.textTheme.displaySmall),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'After bills due by ${DateFormatter.date(o.billsUntil)}',
              style: muted,
            ),
            const Divider(height: AppSpacing.xl),
            _Line('In your accounts', o.inAccounts),
            if (o.upcomingBills.minor != 0)
              _Line(
                'Bills coming up',
                o.upcomingBills,
                tone: MoneyTone.expense,
              ),
            if (o.savings.minor != 0) _Line('Savings', o.savings),
          ],
        ),
      ),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line(this.label, this.money, {this.tone = MoneyTone.balance});

  final String label;
  final Money money;
  final MoneyTone tone;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: [
          Expanded(child: Text(label)),
          MoneyText(money, tone: tone),
        ],
      ),
    );
  }
}

/// Tasks 12.1.3, 12.1.4: this month's money in and out.
class MonthCard extends StatelessWidget {
  const MonthCard({super.key, required this.overview});

  final FinancialOverview overview;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    Widget figure(String label, Widget value) => Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          value,
        ],
      ),
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            figure(
              'Income this month',
              MoneyText(
                overview.incomeThisMonth,
                tone: MoneyTone.income,
                style: theme.textTheme.titleMedium,
              ),
            ),
            const SizedBox(width: AppSpacing.lg),
            figure(
              'Spent this month',
              MoneyText(
                overview.spentThisMonth,
                tone: MoneyTone.expense,
                style: theme.textTheme.titleMedium,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
