import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../forecasting/presentation/widgets/forecast_sections.dart';
import '../../domain/scenario.dart';

/// Tasks 12.3.9-12.3.10: the outlook as it is beside the what-if one.
class ScenarioResultView extends StatelessWidget {
  const ScenarioResultView({super.key, required this.result});

  final ScenarioResult result;

  @override
  Widget build(BuildContext context) {
    final r = result;
    final theme = Theme.of(context);
    final worse = r.difference.isNegative;
    final change = Money(r.difference.minor.abs(), r.difference.currency);
    final String verdict;
    if (r.difference.minor == 0) {
      verdict = 'Your lowest balance stays the same.';
    } else {
      verdict =
          'Your lowest balance would be ${MoneyFormatter.format(change)} '
          '${worse ? 'lower' : 'higher'}.';
    }
    final risk = r.scenarioRiskDate;
    final String shortfall;
    if (risk == null) {
      shortfall = r.baselineRiskDate == null
          ? 'No shortfall expected either way.'
          : 'This would avoid the shortfall expected around '
                '${DateFormatter.date(r.baselineRiskDate!)}.';
    } else if (r.baselineRiskDate == null) {
      shortfall =
          'You may run short around ${DateFormatter.date(risk)}, which '
          'you otherwise wouldn\u2019t.';
    } else {
      shortfall =
          'You may still run short, around ${DateFormatter.date(risk)}.';
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionCard(
          title: 'The effect',
          trailing: const DataKindChip(DataKind.whatIf),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(verdict, style: theme.textTheme.bodyLarge),
              const SizedBox(height: AppSpacing.sm),
              Text(shortfall, style: theme.textTheme.bodyLarge),
              const SizedBox(height: AppSpacing.md),
              Wrap(
                spacing: AppSpacing.xl,
                runSpacing: AppSpacing.sm,
                children: [
                  _Figure('Lowest as things are', r.baselineLowest),
                  _Figure('Lowest with changes', r.scenarioLowest),
                ],
              ),
            ],
          ),
        ),
        if (r.points.length >= 2) ...[
          const SizedBox(height: AppSpacing.md),
          SectionCard(
            title: 'Next ${r.horizonDays} days',
            child: _ComparisonChart(points: r.points),
          ),
        ],
        if (r.assumptions.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.md),
          SectionCard(
            title: 'What this assumes',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final a in r.assumptions)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.xs,
                    ),
                    child: Text('• $a'),
                  ),
              ],
            ),
          ),
        ],
      ],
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

/// Projected (dashed, forecast colour) beside what-if (violet).
class _ComparisonChart extends StatelessWidget {
  const _ComparisonChart({required this.points});

  final List<ComparisonPoint> points;

  @override
  Widget build(BuildContext context) {
    final colors = context.financeColors;
    final scheme = Theme.of(context).colorScheme;
    final labelStyle = Theme.of(context).textTheme.labelMedium;
    final scale = math
        .pow(10, Currencies.of(points.first.baseline.currency).decimals)
        .toDouble();
    final all = [
      for (final p in points) ...[
        p.baseline.minor / scale,
        p.scenario.minor / scale,
      ],
      0.0,
    ];
    final lo = all.reduce(math.min), hi = all.reduce(math.max);
    final pad = (hi - lo) * 0.1 + 1;
    LineChartBarData line(List<double> ys, Color c, List<int>? dash) =>
        LineChartBarData(
          spots: [
            for (var i = 0; i < ys.length; i++) FlSpot(i.toDouble(), ys[i]),
          ],
          color: c,
          barWidth: 2.5,
          dashArray: dash,
          dotData: const FlDotData(show: false),
        );
    Widget key(Color c, String text) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 16, height: 3, color: c),
        const SizedBox(width: AppSpacing.xs),
        Text(text, style: labelStyle),
      ],
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(
          label: 'Balance as things are compared with the what-if.',
          excludeSemantics: true,
          child: AspectRatio(
            aspectRatio: 1.8,
            child: LineChart(
              LineChartData(
                minY: lo - pad,
                maxY: hi + pad,
                gridData: const FlGridData(show: false),
                borderData: FlBorderData(show: false),
                titlesData: const FlTitlesData(show: false),
                lineTouchData: const LineTouchData(enabled: false),
                extraLinesData: ExtraLinesData(
                  horizontalLines: [
                    HorizontalLine(y: 0, color: scheme.outline, strokeWidth: 1),
                  ],
                ),
                lineBarsData: [
                  line(
                    [for (final p in points) p.baseline.minor / scale],
                    colors.forecast,
                    [6, 4],
                  ),
                  line(
                    [for (final p in points) p.scenario.minor / scale],
                    colors.hypothetical,
                    null,
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Wrap(
          spacing: AppSpacing.lg,
          runSpacing: AppSpacing.xs,
          children: [
            key(colors.forecast, 'As things are'),
            key(colors.hypothetical, 'What if'),
          ],
        ),
      ],
    );
  }
}
