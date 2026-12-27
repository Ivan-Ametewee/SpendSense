import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/data_kind_chip.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../domain/scenario.dart';
import '../providers/scenario_providers.dart';
import '../widgets/saved_scenarios_sheet.dart';
import '../widgets/scenario_result_view.dart';
import '../widgets/what_if_event_sheet.dart';

/// Task 12.3.4: financial time travel. Try changes against the forecast
/// without touching real records.
class WhatIfPage extends ConsumerWidget {
  const WhatIfPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(whatIfProvider);
    final notifier = ref.read(whatIfProvider.notifier);
    final currency =
        (ref.watch(accountsProvider).value ?? const [])
            .where((a) => a.isActive)
            .firstOrNull
            ?.currency ??
        AppConstants.defaultCurrency;
    final result = state.result;
    final busy = result?.isLoading ?? false;

    Future<void> add() async {
      final e = await showWhatIfEventSheet(context, currency);
      if (e != null) notifier.add(e);
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(state.savedAs?.name ?? 'What if…'),
        actions: [
          IconButton(
            tooltip: 'Saved what-ifs',
            icon: const Icon(Icons.bookmarks_outlined),
            onPressed: () async {
              final s = await showSavedScenariosSheet(context);
              if (s != null) await notifier.open(s);
            },
          ),
        ],
      ),
      body: ListView(
        padding: AppSpacing.screen.copyWith(
          top: AppSpacing.lg,
          bottom: AppSpacing.xxxl,
        ),
        children: [
          Text(
            'See how a purchase, extra income or a late payment would change '
            'the next 30 days. Nothing here is recorded.',
            style: Theme.of(context).textTheme.bodyLarge,
          ),
          const SizedBox(height: AppSpacing.lg),
          for (final e in state.events)
            _EventTile(
              event: e,
              onRemove: busy ? null : () => notifier.remove(e),
            ),
          OutlinedButton.icon(
            onPressed: busy ? null : add,
            icon: const Icon(Icons.add),
            label: const Text('Add a change'),
          ),
          const SizedBox(height: AppSpacing.lg),
          if (result case AsyncError(:final error)) ...[
            Text(
              ErrorState.messageFor(error),
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          if (state.events.isNotEmpty && result?.hasValue != true)
            FilledButton(
              onPressed: busy ? null : notifier.simulate,
              child: busy
                  ? const SizedBox.square(
                      dimension: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Text(
                      result?.hasError == true ? 'Try again' : 'See the effect',
                    ),
            ),
          if (result case AsyncData(:final value)) ...[
            ScenarioResultView(result: value),
            const SizedBox(height: AppSpacing.md),
            if (state.savedAs == null)
              TextButton.icon(
                onPressed: () => _save(context, ref),
                icon: const Icon(Icons.bookmark_add_outlined),
                label: const Text('Save this what-if'),
              ),
          ],
        ],
      ),
    );
  }

  Future<void> _save(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    final name = await showDialog<String>(
      context: context,
      builder: (_) => const _NameDialog(),
    );
    if (name == null || name.trim().isEmpty) return;
    try {
      await ref.read(whatIfProvider.notifier).save(name);
      HapticFeedback.selectionClick();
      messenger.showSnackBar(const SnackBar(content: Text('What-if saved')));
    } on AppFailure catch (f) {
      messenger.showSnackBar(SnackBar(content: Text(f.message)));
    }
  }
}

class _EventTile extends StatelessWidget {
  const _EventTile({required this.event, required this.onRemove});

  final WhatIf event;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    final colors = context.financeColors;
    final now = DateTime.now();
    final (IconData icon, Widget? amount, String? day) = switch (event) {
      WhatIfExpense(:final amount, :final date) => (
        Icons.shopping_bag_outlined,
        MoneyText(amount, tone: MoneyTone.expense),
        DateFormatter.sameDay(date, now) ? 'Today' : DateFormatter.date(date),
      ),
      WhatIfIncome(:final amount, :final date) => (
        Icons.south_west,
        MoneyText(amount, tone: MoneyTone.income),
        DateFormatter.sameDay(date, now) ? 'Today' : DateFormatter.date(date),
      ),
      WhatIfDelay() => (Icons.schedule, null, null),
    };
    return Card(
      child: ListTile(
        leading: Icon(icon, color: colors.hypothetical),
        title: Text(event.title),
        subtitle: Wrap(
          spacing: AppSpacing.sm,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const DataKindChip(DataKind.whatIf),
            ?amount,
            ?(day == null ? null : Text(day)),
          ],
        ),
        trailing: IconButton(
          tooltip: 'Remove ${event.title}',
          icon: const Icon(Icons.close),
          onPressed: onRemove,
        ),
      ),
    );
  }
}

class _NameDialog extends StatefulWidget {
  const _NameDialog();

  @override
  State<_NameDialog> createState() => _NameDialogState();
}

class _NameDialogState extends State<_NameDialog> {
  final _name = TextEditingController();

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Save this what-if'),
    content: TextField(
      controller: _name,
      autofocus: true,
      decoration: const InputDecoration(labelText: 'Name'),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      TextButton(
        onPressed: () => Navigator.pop(context, _name.text),
        child: const Text('Save'),
      ),
    ],
  );
}
