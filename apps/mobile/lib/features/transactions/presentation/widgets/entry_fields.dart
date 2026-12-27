import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../accounts/domain/account.dart';
import '../../../categories/domain/category.dart';

/// A labelled account picker.
class AccountPicker extends StatelessWidget {
  const AccountPicker({
    super.key,
    required this.label,
    required this.accounts,
    required this.value,
    required this.onChanged,
    this.validator,
    this.enabled = true,
  });

  final String label;
  final List<Account> accounts;
  final String? value;
  final ValueChanged<String?> onChanged;
  final FormFieldValidator<String>? validator;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelLarge),
        const SizedBox(height: AppSpacing.sm),
        DropdownButtonFormField<String>(
          initialValue: value,
          isExpanded: true,
          validator: validator,
          onChanged: enabled ? onChanged : null,
          items: [
            for (final a in accounts)
              DropdownMenuItem(
                value: a.id,
                child: Row(
                  children: [
                    Icon(a.type.icon, size: 20),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(a.name, overflow: TextOverflow.ellipsis),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ],
    );
  }
}

/// Optional category choice as chips; tap the chosen one again to clear.
class CategoryChips extends StatelessWidget {
  const CategoryChips({
    super.key,
    required this.categories,
    required this.selectedId,
    required this.onChanged,
    this.onCreate,
    this.enabled = true,
  });

  final List<Category> categories;
  final String? selectedId;
  final ValueChanged<String?> onChanged;

  /// Offers a "New category" chip (11.3.4) when set.
  final VoidCallback? onCreate;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Category (optional)',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: AppSpacing.sm),
        Wrap(
          spacing: AppSpacing.sm,
          runSpacing: AppSpacing.sm,
          children: [
            for (final c in categories)
              ChoiceChip(
                avatar: Icon(c.icon, size: 18),
                label: Text(c.name),
                selected: c.id == selectedId,
                onSelected: enabled
                    ? (on) => onChanged(on ? c.id : null)
                    : null,
              ),
            if (onCreate != null)
              ActionChip(
                avatar: const Icon(Icons.add, size: 18),
                label: const Text('New category'),
                onPressed: enabled ? onCreate : null,
              ),
          ],
        ),
      ],
    );
  }
}

/// "Today" or the chosen day, with a date picker (no future dates).
class DateField extends StatelessWidget {
  const DateField({
    super.key,
    required this.value,
    required this.onChanged,
    this.enabled = true,
    this.label = 'Date',
    this.firstDate,
    this.lastDate,
  });

  final DateTime value;
  final ValueChanged<DateTime> onChanged;
  final bool enabled;
  final String label;

  /// Defaults: five years back to today.
  final DateTime? firstDate;
  final DateTime? lastDate;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final text = DateFormatter.sameDay(value, now)
        ? 'Today'
        : DateFormatter.date(value);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelLarge),
        const SizedBox(height: AppSpacing.sm),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(alignment: Alignment.centerLeft),
          onPressed: !enabled
              ? null
              : () async {
                  final picked = await showDatePicker(
                    context: context,
                    initialDate: value,
                    firstDate: firstDate ?? DateTime(now.year - 5),
                    lastDate: lastDate ?? now,
                  );
                  if (picked != null) onChanged(atTimeOfDay(picked, now));
                },
          icon: const Icon(Icons.calendar_today_outlined),
          label: Text(text),
        ),
      ],
    );
  }

  /// The picked day at the current time if it's today, else midday.
  static DateTime atTimeOfDay(DateTime day, DateTime now) =>
      DateFormatter.sameDay(day, now)
      ? now
      : DateTime(day.year, day.month, day.day, 12);
}

/// A date that may be left out: "No date" until one is picked, with a
/// way to clear it again.
class OptionalDateField extends StatelessWidget {
  const OptionalDateField({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    required this.firstDate,
    required this.lastDate,
    this.enabled = true,
  });

  final String label;
  final DateTime? value;
  final ValueChanged<DateTime?> onChanged;
  final DateTime firstDate;
  final DateTime lastDate;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final v = value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelLarge),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  alignment: Alignment.centerLeft,
                ),
                onPressed: !enabled
                    ? null
                    : () async {
                        final now = DateTime.now();
                        final picked = await showDatePicker(
                          context: context,
                          initialDate:
                              v ?? (now.isBefore(firstDate) ? firstDate : now),
                          firstDate: firstDate,
                          lastDate: lastDate,
                        );
                        if (picked != null) onChanged(picked);
                      },
                icon: const Icon(Icons.calendar_today_outlined),
                label: Text(v == null ? 'No date' : DateFormatter.date(v)),
              ),
            ),
            if (v != null)
              IconButton(
                tooltip: 'Remove date',
                onPressed: enabled ? () => onChanged(null) : null,
                icon: const Icon(Icons.close),
              ),
          ],
        ),
      ],
    );
  }
}
