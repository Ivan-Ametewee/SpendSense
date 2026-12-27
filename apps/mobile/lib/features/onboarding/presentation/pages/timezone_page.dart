import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../shared/widgets/selectable_tile.dart';
import '../../domain/onboarding_draft.dart';
import '../providers/onboarding_providers.dart';
import '../widgets/onboarding_step.dart';

/// Task 10.3.3: the timezone due dates and reminders follow.
class TimezonePage extends ConsumerWidget {
  const TimezonePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = ref.watch(onboardingDraftProvider).timezone;
    final notifier = ref.read(onboardingDraftProvider.notifier);
    return OnboardingStep(
      step: 2,
      title: 'Your timezone',
      subtitle: 'So "due today" and reminders match your day.',
      actionLabel: 'Continue',
      onAction: () => context.push(RoutePaths.onboardingAccount),
      children: [
        for (final (id, place) in onboardingTimezones)
          SelectableTile(
            title: place,
            subtitle: id,
            selected: id == selected,
            onTap: () => notifier.setTimezone(id),
          ),
      ],
    );
  }
}
