import 'package:flutter/material.dart';

import '../../app/theme/app_spacing.dart';
import '../../app/theme/finance_colors.dart';

/// What kind of figure something is (UI skill §4). Recorded facts get
/// no chip at all.
enum DataKind { expected, projected, whatIf }

/// A small label marking a figure as not (yet) a recorded fact. Always
/// text plus colour, never colour alone.
class DataKindChip extends StatelessWidget {
  const DataKindChip(this.kind, {super.key, this.label});

  final DataKind kind;

  /// Overrides the default label ("Expected", "Projected", "What if").
  final String? label;

  @override
  Widget build(BuildContext context) {
    final colors = context.financeColors;
    final (color, text) = switch (kind) {
      DataKind.expected => (colors.estimated, 'Expected'),
      DataKind.projected => (colors.forecast, 'Projected'),
      DataKind.whatIf => (colors.hypothetical, 'What if'),
    };
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xs / 2,
      ),
      decoration: BoxDecoration(
        border: Border.all(color: color),
        borderRadius: BorderRadius.circular(AppRadius.sm),
      ),
      child: Text(
        label ?? text,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(color: color),
      ),
    );
  }
}
