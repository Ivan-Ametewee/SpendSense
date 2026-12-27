import 'package:flutter/material.dart';

import '../../app/theme/app_spacing.dart';

/// One choice in a single-choice list, shown as a bordered card with a
/// check mark when selected (not by colour alone).
class SelectableTile extends StatelessWidget {
  const SelectableTile({
    super.key,
    required this.title,
    required this.selected,
    required this.onTap,
    this.subtitle,
    this.icon,
  });

  final String title;
  final String? subtitle;
  final IconData? icon;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Semantics(
        inMutuallyExclusiveGroup: true,
        selected: selected,
        button: true,
        child: Material(
          color: selected ? scheme.primaryContainer : scheme.surfaceContainer,
          shape: RoundedRectangleBorder(
            borderRadius: AppRadius.mdAll,
            side: BorderSide(
              color: selected ? scheme.primary : scheme.outlineVariant,
              width: selected ? 2 : 1,
            ),
          ),
          clipBehavior: Clip.antiAlias,
          child: ListTile(
            minTileHeight: AppSpacing.xxxl + AppSpacing.sm,
            leading: icon == null ? null : Icon(icon),
            title: Text(title),
            subtitle: subtitle == null ? null : Text(subtitle!),
            trailing: selected
                ? Icon(Icons.check_circle, color: scheme.primary)
                : const Icon(Icons.circle_outlined),
            onTap: onTap,
          ),
        ),
      ),
    );
  }
}
