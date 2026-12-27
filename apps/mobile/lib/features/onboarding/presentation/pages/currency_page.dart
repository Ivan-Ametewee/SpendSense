import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../shared/widgets/selectable_tile.dart';
import '../providers/onboarding_providers.dart';
import '../widgets/onboarding_step.dart';

/// Task 10.3.2: the currency amounts are shown in.
class CurrencyPage extends ConsumerWidget {
  const CurrencyPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = ref.watch(onboardingDraftProvider).currency;
    final notifier = ref.read(onboardingDraftProvider.notifier);
    return OnboardingStep(
      step: 1,
      title: 'Your currency',
      subtitle: 'Balances and plans are shown in this currency.',
      actionLabel: 'Continue',
      onAction: () => context.push(RoutePaths.onboardingTimezone),
      children: [
        for (final c in Currencies.supported)
          SelectableTile(
            title: '${c.name} (${c.symbol})',
            subtitle: c.code,
            selected: c.code == selected,
            onTap: () => notifier.setCurrency(c.code),
          ),
        const SizedBox(height: AppSpacing.sm),
        Text(
          'More currencies are coming.',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}
