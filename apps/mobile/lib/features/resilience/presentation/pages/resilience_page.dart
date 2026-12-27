import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/resilience.dart';
import '../providers/resilience_providers.dart';
import '../widgets/indicator_card.dart';

/// Task 12.4.4: how prepared you are for the next month, from your own
/// records. Each indicator says how it was worked out.
class ResiliencePage extends ConsumerWidget {
  const ResiliencePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('How prepared am I?')),
      body: AsyncStateView<Resilience>(
        value: ref.watch(resilienceProvider),
        onRetry: () => ref.invalidate(resilienceProvider),
        loading: ListView(
          padding: AppSpacing.screen.copyWith(top: AppSpacing.lg),
          children: const [
            SkeletonBox(height: 120),
            SizedBox(height: AppSpacing.md),
            SkeletonBox(height: 120),
            SizedBox(height: AppSpacing.md),
            SkeletonBox(height: 120),
          ],
        ),
        data: (r) => RefreshIndicator(
          onRefresh: () => ref.refresh(resilienceProvider.future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: AppSpacing.screen.copyWith(
              top: AppSpacing.lg,
              bottom: AppSpacing.xxxl,
            ),
            children: [
              for (final card in indicatorCards(r)) ...[
                card,
                const SizedBox(height: AppSpacing.md),
              ],
              if (r.recommendations.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.md),
                Text(
                  'Things that may help',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.sm),
                for (final m in r.recommendations)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.xs,
                    ),
                    child: Text('• $m'),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Tasks 12.4.5-12.4.7 and the other indicators, in plain words.
List<Widget> indicatorCards(Resilience r) => [
  if (r.obligations case final d?)
    IndicatorCard(
      title: 'Upcoming bills',
      detail: d,
      headline: switch (d.status) {
        'COVERED' => 'Covered',
        'COVERED_BY_EXPECTED_INCOME' => 'Covered once expected income arrives',
        _ => 'Not covered yet',
      },
      tone: d.status == 'COVERED'
          ? IndicatorTone.good
          : IndicatorTone.attention,
      body: r.availableFunds == null
          ? null
          : r.availableFunds!.isNegative
          ? 'Bills in the next 30 days are '
                '${MoneyFormatter.format(Money(-r.availableFunds!.minor, r.availableFunds!.currency))} more than '
                'you have now.'
          : '${MoneyFormatter.format(r.availableFunds!)} left after bills '
                'in the next 30 days.',
    ),
  if (r.emergencyFund case final d?)
    IndicatorCard(
      title: 'Emergency savings',
      detail: d,
      headline: _months(d.value ?? 0),
      tone: (d.value ?? 0) >= 3 ? IndicatorTone.good : IndicatorTone.attention,
      body: 'How long your savings would cover a month of bills.',
    ),
  if (r.incomeReliability case final d?)
    IndicatorCard(
      title: 'Income you\u2019re waiting on',
      detail: d,
      headline: switch (d.status) {
        'HIGH' => 'Mostly certain',
        'MODERATE' => 'Partly uncertain',
        _ => 'Mostly uncertain',
      },
      tone: d.status == 'HIGH' ? IndicatorTone.good : IndicatorTone.attention,
      body: d.value == null
          ? null
          : '${d.value!.round()}% of income expected in the next 30 days '
                'isn\u2019t certain yet, or is late.',
    ),
  if (r.debtPressure case final d?)
    IndicatorCard(
      title: 'Debt repayments',
      detail: d,
      headline: switch (d.status) {
        'LOW' => 'Light',
        'MODERATE' => 'Moderate',
        _ => 'Heavy',
      },
      tone: d.status == 'LOW' ? IndicatorTone.good : IndicatorTone.attention,
    ),
  if (r.cashFlow case final d?)
    IndicatorCard(
      title: 'Next 90 days',
      detail: d,
      headline: switch (d.status) {
        'STABLE' => 'Steady',
        'NEEDS_ATTENTION' => 'Dips below your safety buffer',
        _ => 'May go below zero',
      },
      tone: d.status == 'STABLE' ? IndicatorTone.good : IndicatorTone.attention,
    ),
];

String _months(double v) {
  if (v == 0) return 'No savings yet';
  final s = v.toStringAsFixed(1).replaceAll(RegExp(r'\.0$'), '');
  return v == 1 ? '1 month' : '$s months';
}
