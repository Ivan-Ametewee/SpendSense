import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../domain/affordability.dart';

/// Task 12.4.3: the verdict, the figures behind it and the reasons.
class AffordabilityResult extends StatelessWidget {
  const AffordabilityResult({super.key, required this.assessment});

  final AffordabilityAssessment assessment;

  @override
  Widget build(BuildContext context) {
    final a = assessment;
    final theme = Theme.of(context);
    final colors = context.financeColors;
    final (IconData icon, Color tone) = switch (a.status) {
      AffordabilityStatus.comfortable => (
        Icons.check_circle_outline,
        colors.success,
      ),
      AffordabilityStatus.caution => (Icons.info_outline, colors.estimated),
      AffordabilityStatus.notRecommended => (
        Icons.do_not_disturb_on_outlined,
        colors.estimated,
      ),
      AffordabilityStatus.needInfo => (
        Icons.help_outline,
        theme.colorScheme.onSurfaceVariant,
      ),
    };
    Widget row(String label, Money m) => Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: [
          Expanded(child: Text(label)),
          MoneyText(m),
        ],
      ),
    );
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.md),
        side: BorderSide(color: tone),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(icon, color: tone),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      a.status.label,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                ),
                const DataKindChip(DataKind.projected),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            for (final e in a.explanations)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: Text(e, style: theme.textTheme.bodyLarge),
              ),
            if (a.status != AffordabilityStatus.needInfo) ...[
              const Divider(height: AppSpacing.xl),
              row('Available now, after bills', a.availableNow),
              row('Right after buying', a.afterPurchase),
              row(
                'Lowest ahead (${DateFormatter.date(a.lowestDate)})',
                a.lowest,
              ),
              if (a.safetyBuffer.minor > 0)
                row('Your safety buffer', a.safetyBuffer),
            ],
            if (a.uncovered.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.md),
              Text('Would be left short', style: theme.textTheme.titleSmall),
              for (final o in a.uncovered)
                Padding(
                  padding: const EdgeInsets.only(top: AppSpacing.xs),
                  child: Text(
                    '${o.name}: ${MoneyFormatter.format(o.amount)}, '
                    '${DateFormatter.due(o.dueDate, DateTime.now()).toLowerCase()}',
                  ),
                ),
            ] else if (a.nextObligation case final o?) ...[
              const SizedBox(height: AppSpacing.md),
              Text(
                'Next bill: ${o.name}, ${MoneyFormatter.format(o.amount)} on '
                '${DateFormatter.date(o.dueDate)}.',
                style: theme.textTheme.bodyMedium,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
