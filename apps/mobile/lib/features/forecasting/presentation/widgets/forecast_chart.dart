import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/models/money.dart';
import '../../domain/forecast.dart';

/// Task 12.2.5: projected balance per day. Dashed (projected, skill §4),
/// with the safety buffer and zero marked. Positions are doubles for
/// drawing only; every label is the exact server figure.
class ForecastChart extends StatelessWidget {
  const ForecastChart({super.key, required this.forecast});

  final Forecast forecast;

  @override
  Widget build(BuildContext context) {
    final points = forecast.points;
    if (points.length < 2) return const SizedBox.shrink();
    final colors = context.financeColors;
    final scheme = Theme.of(context).colorScheme;
    final labelStyle = Theme.of(context).textTheme.labelMedium;
    final decimals = Currencies.of(forecast.startingBalance.currency).decimals;
    final scale = math.pow(10, decimals).toDouble();
    double y(Money m) => m.minor / scale;

    final buffer = forecast.assumptions.safetyBuffer;
    final values = [...points.map((p) => y(p.balance)), 0.0, y(buffer)];
    final lo = values.reduce(math.min);
    final hi = values.reduce(math.max);
    final pad = (hi - lo) * 0.1 + 1;
    final interval = ((hi - lo + 2 * pad) / 4).ceilToDouble();

    final lowest = forecast.lowestBalance;
    return Semantics(
      label:
          'Projected balance over ${forecast.horizonDays} days, from '
          '${MoneyFormatter.spoken(forecast.startingBalance)} today. Lowest '
          '${MoneyFormatter.spoken(lowest)}.',
      excludeSemantics: true,
      child: AspectRatio(
        aspectRatio: 1.6,
        child: Padding(
          padding: const EdgeInsets.only(right: AppSpacing.lg),
          child: LineChart(
            LineChartData(
              minY: lo - pad,
              maxY: hi + pad,
              minX: 0,
              maxX: (points.length - 1).toDouble(),
              gridData: FlGridData(
                drawVerticalLine: false,
                horizontalInterval: interval,
                getDrawingHorizontalLine: (_) =>
                    FlLine(color: scheme.outlineVariant, strokeWidth: 1),
              ),
              borderData: FlBorderData(show: false),
              titlesData: FlTitlesData(
                topTitles: const AxisTitles(),
                rightTitles: const AxisTitles(),
                leftTitles: AxisTitles(
                  sideTitles: SideTitles(
                    showTitles: true,
                    reservedSize: 52,
                    interval: interval,
                    getTitlesWidget: (v, meta) => SideTitleWidget(
                      meta: meta,
                      child: Text(_compact(v), style: labelStyle),
                    ),
                  ),
                ),
                bottomTitles: AxisTitles(
                  sideTitles: SideTitles(
                    showTitles: true,
                    reservedSize: 28,
                    interval: ((points.length - 1) / 3).ceilToDouble(),
                    getTitlesWidget: (v, meta) {
                      final i = v.round();
                      if (i < 0 || i >= points.length) {
                        return const SizedBox.shrink();
                      }
                      final d = points[i].date;
                      return SideTitleWidget(
                        meta: meta,
                        child: Text(
                          i == 0 ? 'Today' : '${d.day}/${d.month}',
                          style: labelStyle,
                        ),
                      );
                    },
                  ),
                ),
              ),
              extraLinesData: ExtraLinesData(
                horizontalLines: [
                  HorizontalLine(y: 0, color: scheme.outline, strokeWidth: 1),
                  if (buffer.minor > 0)
                    HorizontalLine(
                      y: y(buffer),
                      color: colors.estimated,
                      strokeWidth: 1.5,
                      dashArray: [4, 4],
                      label: HorizontalLineLabel(
                        show: true,
                        alignment: Alignment.topLeft,
                        style: labelStyle?.copyWith(color: colors.estimated),
                        labelResolver: (_) => 'Safety buffer',
                      ),
                    ),
                ],
              ),
              lineTouchData: LineTouchData(
                touchTooltipData: LineTouchTooltipData(
                  getTooltipItems: (spots) => [
                    for (final s in spots)
                      LineTooltipItem(
                        '${DateFormatter.date(points[s.x.round()].date)}\n'
                        '${MoneyFormatter.format(points[s.x.round()].balance)}',
                        TextStyle(color: scheme.onInverseSurface),
                      ),
                  ],
                ),
              ),
              lineBarsData: [
                LineChartBarData(
                  spots: [
                    for (var i = 0; i < points.length; i++)
                      FlSpot(i.toDouble(), y(points[i].balance)),
                  ],
                  color: colors.forecast,
                  barWidth: 2.5,
                  dashArray: [6, 4],
                  dotData: const FlDotData(show: false),
                  // Shade between the line and zero where it goes negative.
                  aboveBarData: BarAreaData(
                    show: true,
                    applyCutOffY: true,
                    cutOffY: 0,
                    color: scheme.error.withValues(alpha: 0.12),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// Axis labels only: 12.4k, 950, -1.2k (never read as exact figures).
  static String _compact(double v) {
    final a = v.abs();
    final s = a >= 1000
        ? '${(a / 1000).toStringAsFixed(a >= 10000 ? 0 : 1)}k'
        : a.toStringAsFixed(0);
    return v < 0 ? '\u2212$s' : s;
  }
}
