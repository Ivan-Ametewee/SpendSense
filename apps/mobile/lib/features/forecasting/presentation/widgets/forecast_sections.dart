import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../domain/forecast.dart';

/// A plain card with a title.
class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    required this.title,
    required this.child,
    this.trailing,
  });

  final String title;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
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
                ?trailing,
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            child,
          ],
        ),
      ),
    );
  }
}

/// Task 12.2.6: will you run short, and when. Calm copy (skill §7).
class ShortfallCard extends StatelessWidget {
  const ShortfallCard({super.key, required this.forecast});

  final Forecast forecast;

  @override
  Widget build(BuildContext context) {
    final f = forecast;
    final theme = Theme.of(context);
    final colors = context.financeColors;
    final date = f.riskDate;
    final short = f.shortfallRisk && date != null;
    final belowZero = f.lowestBalance.isNegative;
    final buffer = f.assumptions.safetyBuffer;
    final String message;
    if (!short) {
      message = 'No shortfall expected in the next ${f.horizonDays} days.';
    } else if (belowZero) {
      message =
          'You may run short by ${MoneyFormatter.format(Money(-f.lowestBalance.minor, f.lowestBalance.currency))} '
          'around ${DateFormatter.date(date)}.';
    } else {
      message =
          'Your balance may dip below your ${MoneyFormatter.format(buffer)} '
          'safety buffer around ${DateFormatter.date(date)}.';
    }
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: BorderSide(
          color: short ? colors.estimated : theme.colorScheme.outlineVariant,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  short ? Icons.info_outline : Icons.check_circle_outline,
                  color: short ? colors.estimated : colors.success,
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    short ? 'Needs attention' : 'On track',
                    style: theme.textTheme.titleMedium,
                  ),
                ),
                const DataKindChip(DataKind.projected),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(message, style: theme.textTheme.bodyLarge),
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: AppSpacing.lg,
              runSpacing: AppSpacing.sm,
              children: [
                _Figure('Today', f.startingBalance),
                _Figure('Lowest ahead', f.lowestBalance),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Figure extends StatelessWidget {
  const _Figure(this.label, this.money);

  final String label;
  final Money money;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        MoneyText(money, style: theme.textTheme.titleMedium),
      ],
    );
  }
}

/// Task 12.2.11: money in (recorded vs only expected) and out over the
/// forecast, so estimates never pass for facts.
class FlowsCard extends StatelessWidget {
  const FlowsCard({super.key, required this.forecast});

  final Forecast forecast;

  @override
  Widget build(BuildContext context) {
    final currency = forecast.startingBalance.currency;
    var confirmed = 0, expected = 0, out = 0;
    for (final p in forecast.points) {
      confirmed += p.confirmedInflow.minor;
      expected += p.estimatedInflow.minor;
      out += p.outflow.minor;
    }
    Widget line(String label, int minor, MoneyTone tone, {Widget? chip}) =>
        Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
          child: Row(
            children: [
              Expanded(
                child: Wrap(
                  spacing: AppSpacing.sm,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [Text(label), ?chip],
                ),
              ),
              MoneyText(Money(minor, currency), tone: tone),
            ],
          ),
        );
    return SectionCard(
      title: 'Next ${forecast.horizonDays} days',
      child: Column(
        children: [
          line('Income you have confirmed', confirmed, MoneyTone.income),
          line(
            'Income you expect',
            expected,
            MoneyTone.income,
            chip: const DataKindChip(DataKind.expected),
          ),
          line('Bills and planned spending', out, MoneyTone.expense),
        ],
      ),
    );
  }
}

/// Task 12.2.10: what the numbers assume, in words.
class AssumptionsCard extends StatelessWidget {
  const AssumptionsCard({super.key, required this.forecast});

  final Forecast forecast;

  @override
  Widget build(BuildContext context) {
    final a = forecast.assumptions;
    final confidence = switch (a.minimumIncomeConfidence) {
      'LOW' => 'all expected income',
      'MEDIUM' => 'expected income marked Likely or Certain',
      _ => 'only expected income marked Certain',
    };
    final lines = [
      'Starts from your recorded balance today.',
      if (a.includeExpectedIncome)
        'Counts $confidence.'
      else
        'Leaves out expected income.',
      if (a.incomeDelayDays > 0)
        'Assumes income arrives ${a.incomeDelayDays} days late.',
      if (a.includePlannedExpenses)
        'Counts your bills and planned payments.'
      else
        'Leaves out bills and planned payments.',
      if (a.safetyBuffer.minor > 0)
        'Warns below your ${MoneyFormatter.format(a.safetyBuffer)} safety buffer.'
      else
        'Warns if your balance could go below zero.',
      'Doesn\u2019t guess everyday spending you haven\u2019t planned.',
    ];
    return SectionCard(
      title: 'What this assumes',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final l in lines)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
              child: Text('• $l'),
            ),
        ],
      ),
    );
  }
}
