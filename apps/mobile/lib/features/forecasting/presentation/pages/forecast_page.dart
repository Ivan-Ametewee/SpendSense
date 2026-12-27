import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/forecast.dart';
import '../providers/forecast_providers.dart';
import '../widgets/forecast_chart.dart';
import '../widgets/forecast_sections.dart';

/// Task 12.2.4: the Plan tab. Where your balance is heading over the next
/// 30 days, from the server's deterministic forecast.
class ForecastPage extends ConsumerWidget {
  const ForecastPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final allowance = ref.watch(allowanceProvider);
    // 12.2.12: without a cash, bank or Mobile Money account there is no
    // balance to project from; say so rather than show made-up numbers.
    if (allowance.value?.insufficientData ?? false) {
      return Scaffold(
        appBar: AppBar(title: const Text('Plan')),
        body: EmptyState(
          icon: Icons.query_stats,
          message:
              'Add a cash, bank or Mobile Money account to see where your '
              'money is heading.',
          actionLabel: 'Add account',
          onAction: () => context.push(RoutePaths.newAccount),
        ),
      );
    }
    final forecast = ref.watch(forecastProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Plan')),
      body: AsyncStateView<Forecast>(
        value: forecast,
        loading: const _Skeleton(),
        onRetry: () => ref.invalidate(forecastProvider),
        data: (f) => RefreshIndicator(
          onRefresh: () => ref.read(forecastProvider.notifier).recalculate(),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: AppSpacing.screen.copyWith(
              top: AppSpacing.lg,
              bottom: AppSpacing.xxxl,
            ),
            children: [
              ShortfallCard(forecast: f),
              const SizedBox(height: AppSpacing.md),
              const _PlanTools(),
              const SizedBox(height: AppSpacing.md),
              SectionCard(
                title: 'Projected balance',
                trailing: const DataKindChip(DataKind.projected),
                child: ForecastChart(forecast: f),
              ),
              const SizedBox(height: AppSpacing.md),
              _AllowanceCard(value: allowance),
              const SizedBox(height: AppSpacing.md),
              FlowsCard(forecast: f),
              const SizedBox(height: AppSpacing.md),
              AssumptionsCard(forecast: f),
              const SizedBox(height: AppSpacing.md),
              _Calculated(forecast: f),
              const _History(),
            ],
          ),
        ),
      ),
    );
  }
}

/// Ways to look ahead from here (12.3, 12.4).
class _PlanTools extends StatelessWidget {
  const _PlanTools();

  @override
  Widget build(BuildContext context) {
    Widget tool(IconData icon, String title, String subtitle, String path) =>
        ListTile(
          leading: Icon(icon),
          title: Text(title),
          subtitle: Text(subtitle),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push(path),
        );
    return Card(
      child: Column(
        children: [
          tool(
            Icons.shopping_cart_outlined,
            'Can I afford it?',
            'Check a purchase first',
            RoutePaths.affordability,
          ),
          tool(
            Icons.alt_route,
            'Try a what-if',
            'See how a change plays out',
            RoutePaths.whatIf,
          ),
          tool(
            Icons.shield_outlined,
            'How prepared am I?',
            'Bills, savings and income at a glance',
            RoutePaths.resilience,
          ),
        ],
      ),
    );
  }
}

class _Skeleton extends StatelessWidget {
  const _Skeleton();

  @override
  Widget build(BuildContext context) => ListView(
    padding: AppSpacing.screen.copyWith(top: AppSpacing.lg),
    children: const [
      SkeletonBox(height: 140),
      SizedBox(height: AppSpacing.md),
      SkeletonBox(height: 240),
      SizedBox(height: AppSpacing.md),
      SkeletonBox(height: 96),
    ],
  );
}

/// Task 12.2.7: a daily guideline, labelled as such.
class _AllowanceCard extends StatelessWidget {
  const _AllowanceCard({required this.value});

  final AsyncValue<Allowance> value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final a = value.value;
    final Widget body;
    if (a == null) {
      body = value.hasError
          ? const Text("This couldn't load. Pull down to try again.")
          : const SkeletonBox();
    } else if (a.status == 'NO_DISCRETIONARY_FUNDS' || a.amount == null) {
      body = const Text(
        'Nothing is spare once bills and your safety buffer are covered. '
        'Spending now may leave you short.',
      );
    } else {
      final until = a.nextCriticalDate;
      body = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.end,
            spacing: AppSpacing.xs,
            children: [
              MoneyText(a.amount!, style: theme.textTheme.headlineSmall),
              const Text('a day'),
            ],
          ),
          if (until != null)
            Text(
              'Until ${DateFormatter.date(until)}, after bills and your '
              'safety buffer.',
              style: theme.textTheme.bodyMedium,
            ),
        ],
      );
    }
    return SectionCard(
      title: 'You could spend about',
      trailing: const DataKindChip(DataKind.projected, label: 'Guideline'),
      child: body,
    );
  }
}

class _Calculated extends ConsumerWidget {
  const _Calculated({required this.forecast});

  final Forecast forecast;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final at = forecast.calculatedAt;
    final now = DateTime.now();
    final when = at == null
        ? null
        : DateFormatter.sameDay(at, now)
        ? 'today at ${DateFormatter.time(at)}'
        : '${DateFormatter.date(at)} at ${DateFormatter.time(at)}';
    return Row(
      children: [
        Expanded(
          child: Text(
            when == null ? 'Projected' : 'Calculated $when',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ),
        TextButton.icon(
          onPressed: () => ref.read(forecastProvider.notifier).recalculate(),
          icon: const Icon(Icons.refresh),
          label: const Text('Recalculate'),
        ),
      ],
    );
  }
}

/// Task 12.2.9: earlier forecasts, to see how the outlook changed.
class _History extends ConsumerWidget {
  const _History();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final history = ref.watch(forecastHistoryProvider).value ?? const [];
    if (history.length < 2) return const SizedBox.shrink();
    return ExpansionTile(
      tilePadding: EdgeInsets.zero,
      title: const Text('Earlier forecasts'),
      children: [
        for (final f in history.skip(1))
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(
              f.calculatedAt == null
                  ? 'Forecast'
                  : '${DateFormatter.date(f.calculatedAt!)}, '
                        '${DateFormatter.time(f.calculatedAt!)}',
            ),
            subtitle: Text(
              f.shortfallRisk && f.riskDate != null
                  ? 'Lowest ${MoneyFormatter.format(f.lowestBalance)} · '
                        'short around ${DateFormatter.date(f.riskDate!)}'
                  : 'Lowest ${MoneyFormatter.format(f.lowestBalance)} · on track',
            ),
          ),
      ],
    );
  }
}
