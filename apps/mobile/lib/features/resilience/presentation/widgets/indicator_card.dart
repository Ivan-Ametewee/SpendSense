import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../domain/resilience.dart';

enum IndicatorTone { good, attention, unknown }

/// One resilience indicator: a plain headline, what it means, and how it
/// was worked out (transparent, never a score).
class IndicatorCard extends StatelessWidget {
  const IndicatorCard({
    super.key,
    required this.title,
    required this.detail,
    required this.headline,
    required this.tone,
    this.body,
  });

  final String title;
  final IndicatorDetail detail;
  final String headline;
  final IndicatorTone tone;
  final String? body;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = context.financeColors;
    final (IconData icon, Color color) = switch (tone) {
      IndicatorTone.good => (Icons.check_circle_outline, colors.success),
      IndicatorTone.attention => (Icons.info_outline, colors.estimated),
      IndicatorTone.unknown => (
        Icons.help_outline,
        theme.colorScheme.onSurfaceVariant,
      ),
    };
    final text = detail.unavailable ? detail.reason : body;
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.lg,
          0,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Row(
              children: [
                Icon(icon, color: color),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    detail.unavailable ? 'Not enough information' : headline,
                    style: theme.textTheme.titleMedium,
                  ),
                ),
              ],
            ),
            if (text != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(text, style: theme.textTheme.bodyMedium),
            ],
            Theme(
              data: theme.copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                tilePadding: EdgeInsets.zero,
                title: Text(
                  'How this is worked out',
                  style: theme.textTheme.labelLarge,
                ),
                expandedAlignment: Alignment.centerLeft,
                childrenPadding: const EdgeInsets.only(bottom: AppSpacing.lg),
                children: [Text(detail.formula)],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
