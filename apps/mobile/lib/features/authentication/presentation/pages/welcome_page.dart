import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/providers/app_providers.dart';
import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';

/// Placeholder authentication entry screen (real screen: Task 10.2.1).
class WelcomePage extends ConsumerWidget {
  const WelcomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final textTheme = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: Text(ref.watch(appNameProvider))),
      body: ListView(
        padding: AppSpacing.screen,
        children: [
          const SizedBox(height: AppSpacing.lg),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Total balance', style: textTheme.labelMedium),
                  const SizedBox(height: AppSpacing.xs),
                  Text('GH₵0.00', style: textTheme.displaySmall),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.xl),
          Text('Your money, clearly', style: textTheme.headlineSmall),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'See where you stand, what is coming up and what you can safely spend.',
            style: textTheme.bodyLarge,
          ),
          const SizedBox(height: AppSpacing.xl),
          FilledButton(
            onPressed: () => context.go(RoutePaths.home),
            child: const Text('Get started'),
          ),
        ],
      ),
    );
  }
}
