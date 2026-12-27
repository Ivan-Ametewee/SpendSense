import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../domain/coach.dart';

/// Task 13.1.7: one message. The coach's words sit in a bubble marked as
/// an explanation; the verified figures behind them sit apart (13.2).
class MessageBubble extends StatelessWidget {
  const MessageBubble({super.key, required this.message, this.onRetry});

  final CoachMessage message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    Widget bubble(double maxWidth) => Container(
      constraints: BoxConstraints(maxWidth: maxWidth * 0.85),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: m.isUser ? scheme.primaryContainer : scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: m.isUser ? null : Border.all(color: scheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (!m.isUser)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Text(
                'Coach',
                style: theme.textTheme.labelMedium?.copyWith(
                  color: scheme.onSurfaceVariant,
                ),
              ),
            ),
          Text(
            m.text,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: m.isUser ? scheme.onPrimaryContainer : null,
            ),
          ),
        ],
      ),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Column(
        crossAxisAlignment: m.isUser
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        children: [
          LayoutBuilder(
            builder: (context, c) => Align(
              alignment: m.isUser
                  ? Alignment.centerRight
                  : Alignment.centerLeft,
              child: bubble(c.maxWidth),
            ),
          ),
          if (m.failed)
            TextButton.icon(
              onPressed: onRetry,
              icon: Icon(Icons.refresh, color: scheme.error),
              label: Text(
                'Not sent. Try again',
                style: TextStyle(color: scheme.error),
              ),
            ),
          if (m.facts.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            SupportingFacts(facts: m.facts),
          ],
          if (m.reference case final r?) ...[
            const SizedBox(height: AppSpacing.sm),
            ResultReferenceCard(reference: r),
          ],
        ],
      ),
    );
  }
}

/// Task 13.2.1: the figures the answer is built on, straight from
/// SpendSense's calculations rather than the AI's text.
class SupportingFacts extends StatelessWidget {
  const SupportingFacts({super.key, required this.facts});

  final List<SupportingFact> facts;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.verified_outlined, size: 18),
                const SizedBox(width: AppSpacing.xs),
                Text('Supporting figures', style: theme.textTheme.labelLarge),
              ],
            ),
            for (final f in facts)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.sm),
                child: Wrap(
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.xs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(f.label, style: theme.textTheme.bodyMedium),
                    Text(f.value, style: theme.textTheme.titleSmall),
                    ?FactKindChip.orNull(f.kind),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Task 13.2.2: recorded figures stay plain; anything else says what it is.
class FactKindChip {
  static Widget? orNull(FactKind kind) => switch (kind) {
    FactKind.recorded => null,
    FactKind.projected => const DataKindChip(DataKind.projected),
    FactKind.estimated => const DataKindChip(
      DataKind.expected,
      label: 'Estimated',
    ),
    FactKind.hypothetical => const DataKindChip(DataKind.whatIf),
  };
}

/// Tasks 13.2.3-13.2.4: the forecast, what-if or check behind an answer;
/// opens the full screen to inspect it.
class ResultReferenceCard extends StatelessWidget {
  const ResultReferenceCard({super.key, required this.reference});

  final ResultReference reference;

  @override
  Widget build(BuildContext context) {
    final (
      IconData icon,
      String title,
      String subtitle,
      String path,
    ) = switch (reference) {
      ForecastReference(:final lowest, :final shortfall, :final riskDate) => (
        Icons.query_stats,
        'From your forecast',
        [
          if (lowest != null) 'Lowest ${MoneyFormatter.format(lowest)}',
          if (shortfall && riskDate != null)
            'short around ${DateFormatter.date(riskDate)}',
        ].join(' · '),
        RoutePaths.plan,
      ),
      ScenarioReference(:final lowest, :final difference) => (
        Icons.alt_route,
        'From a what-if',
        [
          if (lowest != null) 'Lowest ${MoneyFormatter.format(lowest)}',
          if (difference != null) 'change ${MoneyFormatter.format(difference)}',
        ].join(' · '),
        RoutePaths.whatIf,
      ),
      AffordabilityReference(:final purchase) => (
        Icons.shopping_cart_outlined,
        'From an affordability check',
        purchase == null ? '' : 'For ${MoneyFormatter.format(purchase)}',
        RoutePaths.affordability,
      ),
    };
    return Card(
      margin: EdgeInsets.zero,
      child: ListTile(
        leading: Icon(icon),
        title: Text(title),
        subtitle: subtitle.isEmpty ? null : Text(subtitle),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => context.push(path),
      ),
    );
  }
}

/// Task 13.2.5: tap a suggested question to ask it.
class FollowUpQuestions extends StatelessWidget {
  const FollowUpQuestions({
    super.key,
    required this.questions,
    required this.onAsk,
  });

  final List<String> questions;
  final ValueChanged<String> onAsk;

  @override
  Widget build(BuildContext context) => Wrap(
    spacing: AppSpacing.sm,
    runSpacing: AppSpacing.sm,
    children: [
      for (final q in questions)
        ActionChip(label: Text(q), onPressed: () => onAsk(q)),
    ],
  );
}

/// Task 13.1.11: shown while the coach works on a reply.
class ThinkingBubble extends StatelessWidget {
  const ThinkingBubble({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Align(
      alignment: Alignment.centerLeft,
      child: Semantics(
        liveRegion: true,
        label: 'The coach is working on an answer',
        child: Container(
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(
            color: theme.colorScheme.surfaceContainer,
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox.square(
                dimension: 16,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
              const SizedBox(width: AppSpacing.sm),
              Text('Checking your numbers…', style: theme.textTheme.bodyMedium),
            ],
          ),
        ),
      ),
    );
  }
}
