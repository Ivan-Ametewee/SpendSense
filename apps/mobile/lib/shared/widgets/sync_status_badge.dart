import 'package:flutter/material.dart';

import '../../app/theme/app_spacing.dart';
import '../../app/theme/finance_colors.dart';

/// UI skill §4: an entry kept on the phone. "Pending sync" while it waits;
/// "Needs attention" when the server couldn't take it.
class SyncStatusBadge extends StatelessWidget {
  const SyncStatusBadge({super.key, this.needsAttention = false});

  final bool needsAttention;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = needsAttention
        ? context.financeColors.estimated
        : theme.colorScheme.onSurfaceVariant;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          needsAttention ? Icons.sync_problem : Icons.cloud_off_outlined,
          size: 16,
          color: color,
        ),
        const SizedBox(width: AppSpacing.xs),
        Text(
          needsAttention ? 'Needs attention' : 'Pending sync',
          style: theme.textTheme.labelMedium?.copyWith(color: color),
        ),
      ],
    );
  }
}
