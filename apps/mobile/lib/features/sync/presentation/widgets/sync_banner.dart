import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../app/theme/finance_colors.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/money_text.dart';
import '../../../../shared/widgets/sync_status_badge.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../transactions/domain/transaction.dart';
import '../../domain/sync.dart';
import '../providers/sync_providers.dart';

/// Tasks 14.2.4 and 14.3.11: shown while entries are kept on the phone.
/// Hidden when everything is synced.
class SyncBanner extends ConsumerWidget {
  const SyncBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final entries = ref.watch(pendingEntriesProvider).value ?? const [];
    if (entries.isEmpty) return const SizedBox.shrink();
    final progress = ref.watch(syncEngineProvider);
    final problems = entries.where((e) => e.state.needsUser).length;
    final waiting = entries.length - problems;
    final theme = Theme.of(context);
    final String title;
    if (problems > 0) {
      title = problems == 1
          ? '1 entry needs your attention'
          : '$problems entries need your attention';
    } else {
      title = waiting == 1
          ? '1 entry saved on this phone'
          : '$waiting entries saved on this phone';
    }
    final String detail;
    if (progress.syncing) {
      detail = 'Syncing…';
    } else if (problems > 0) {
      detail = 'The server couldn\u2019t take it as it is.';
    } else if (progress.offline) {
      detail = 'You\u2019re offline. It will sync when you\u2019re back.';
    } else {
      detail = 'Waiting to sync.';
    }
    return Card(
      margin: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.sm,
        AppSpacing.lg,
        AppSpacing.sm,
      ),
      child: ListTile(
        leading: SyncStatusBadgeIcon(needsAttention: problems > 0),
        title: Text(title),
        subtitle: Text(detail, style: theme.textTheme.bodyMedium),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => showModalBottomSheet<void>(
          context: context,
          // Above the shell, so a snackbar can't cover Sync now.
          useRootNavigator: true,
          isScrollControlled: true,
          showDragHandle: true,
          builder: (_) => const PendingEntriesSheet(),
        ),
      ),
    );
  }
}

class SyncStatusBadgeIcon extends StatelessWidget {
  const SyncStatusBadgeIcon({super.key, required this.needsAttention});

  final bool needsAttention;

  @override
  Widget build(BuildContext context) => Icon(
    needsAttention ? Icons.sync_problem : Icons.cloud_off_outlined,
    color: needsAttention ? context.financeColors.estimated : null,
  );
}

/// The entries on the phone, with Sync now and, for ones the server
/// couldn't take, Try again or Discard (Task 14.3.10).
class PendingEntriesSheet extends ConsumerWidget {
  const PendingEntriesSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final entries = ref.watch(pendingEntriesProvider).value ?? const [];
    final progress = ref.watch(syncEngineProvider);
    final engine = ref.read(syncEngineProvider.notifier);
    final names = {
      for (final a in ref.watch(accountsProvider).value ?? const [])
        a.id: a.name,
    };
    final last = progress.lastSyncAt;
    return SafeArea(
      child: Padding(
        padding: AppSpacing.screen.copyWith(bottom: AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Saved on this phone',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              last == null
                  ? 'Not synced yet.'
                  : 'Last synced at ${DateFormatter.time(last)}.',
            ),
            Flexible(
              child: entries.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.symmetric(vertical: AppSpacing.xl),
                      child: Text('Everything is synced.'),
                    )
                  : ListView(
                      shrinkWrap: true,
                      children: [
                        for (final e in entries)
                          _EntryRow(
                            entry: e,
                            account: names[e.accountId],
                            onResend: () => engine.resend(e.operationId),
                            onDiscard: () => _discard(context, engine, e),
                          ),
                      ],
                    ),
            ),
            const SizedBox(height: AppSpacing.md),
            FilledButton.icon(
              onPressed: progress.syncing || entries.isEmpty
                  ? null
                  : engine.syncNow,
              icon: const Icon(Icons.sync),
              label: Text(progress.syncing ? 'Syncing…' : 'Sync now'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _discard(
    BuildContext context,
    SyncEngine engine,
    PendingEntry e,
  ) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Discard this entry?'),
        content: const Text('It was never recorded, so nothing else changes.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Keep it'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Discard'),
          ),
        ],
      ),
    );
    if (ok == true) await engine.discard(e.operationId);
  }
}

class _EntryRow extends StatelessWidget {
  const _EntryRow({
    required this.entry,
    required this.account,
    required this.onResend,
    required this.onDiscard,
  });

  final PendingEntry entry;
  final String? account;
  final VoidCallback onResend;
  final VoidCallback onDiscard;

  @override
  Widget build(BuildContext context) {
    final e = entry;
    final income = e.type == TransactionType.income;
    final title = (e.description?.trim().isNotEmpty ?? false)
        ? e.description!
        : income
        ? 'Income'
        : 'Expense';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  style: Theme.of(context).textTheme.titleSmall,
                ),
              ),
              MoneyText(
                e.amount,
                tone: income ? MoneyTone.income : MoneyTone.expense,
              ),
            ],
          ),
          Wrap(
            spacing: AppSpacing.sm,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text([?account, DateFormatter.date(e.date)].join(' · ')),
              SyncStatusBadge(needsAttention: e.state.needsUser),
            ],
          ),
          if (e.state.needsUser) ...[
            if (e.error case final message?)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text(message),
              ),
            Wrap(
              spacing: AppSpacing.sm,
              children: [
                TextButton(onPressed: onResend, child: const Text('Try again')),
                TextButton(onPressed: onDiscard, child: const Text('Discard')),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
