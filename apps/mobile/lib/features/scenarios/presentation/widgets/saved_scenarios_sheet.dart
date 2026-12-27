import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/scenario.dart';
import '../providers/scenario_providers.dart';

/// Task 12.3.11: what-ifs kept for later; tapping one reopens it.
Future<SavedScenario?> showSavedScenariosSheet(BuildContext context) =>
    showModalBottomSheet<SavedScenario>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const SavedScenariosSheet(),
    );

class SavedScenariosSheet extends ConsumerWidget {
  const SavedScenariosSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedScenariosProvider);
    return SafeArea(
      child: Padding(
        padding: AppSpacing.screen.copyWith(bottom: AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Saved what-ifs',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            Flexible(
              child: AsyncStateView<List<SavedScenario>>(
                value: saved,
                onRetry: () => ref.invalidate(savedScenariosProvider),
                data: (list) => list.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(AppSpacing.lg),
                        child: Text('Nothing saved yet.'),
                      )
                    : ListView(
                        shrinkWrap: true,
                        children: [
                          for (final s in list)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text(s.name),
                              subtitle: Text(
                                s.events.map((e) => e.title).join(', '),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                              onTap: () => Navigator.pop(context, s),
                              trailing: IconButton(
                                tooltip: 'Delete ${s.name}',
                                icon: const Icon(Icons.delete_outline),
                                onPressed: () =>
                                    ref.read(whatIfProvider.notifier).delete(s),
                              ),
                            ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
