import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../shared/widgets/app_text_field.dart';

/// Number of question steps after the introduction.
const onboardingSteps = 4;

/// Shared layout: progress, title, content and the primary action pinned
/// to the bottom where the thumb is.
class OnboardingStep extends StatelessWidget {
  const OnboardingStep({
    super.key,
    required this.step,
    required this.title,
    required this.subtitle,
    required this.children,
    required this.actionLabel,
    required this.onAction,
    this.busy = false,
    this.error,
  });

  final int step;
  final String title;
  final String subtitle;
  final List<Widget> children;
  final String actionLabel;
  final VoidCallback onAction;
  final bool busy;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Step $step of $onboardingSteps',
          style: theme.textTheme.labelLarge,
        ),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(4),
          child: LinearProgressIndicator(
            value: step / onboardingSteps,
            semanticsLabel: 'Setup progress',
            semanticsValue: 'Step $step of $onboardingSteps',
          ),
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: AppSpacing.screen.copyWith(
            top: AppSpacing.xl,
            bottom: AppSpacing.xl,
          ),
          children: [
            Text(title, style: theme.textTheme.headlineSmall),
            const SizedBox(height: AppSpacing.sm),
            Text(
              subtitle,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            ...children,
          ],
        ),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.sm,
            AppSpacing.lg,
            AppSpacing.lg,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (error != null) ...[
                InlineError(error!),
                const SizedBox(height: AppSpacing.md),
              ],
              SubmitButton(label: actionLabel, busy: busy, onPressed: onAction),
            ],
          ),
        ),
      ),
    );
  }
}
