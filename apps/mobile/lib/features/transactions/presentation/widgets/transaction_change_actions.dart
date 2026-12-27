import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../domain/transaction.dart';
import '../providers/transaction_providers.dart';

/// Task 11.2.15: correct or reverse a posted transaction. Nothing is
/// edited in place; the server keeps the original for the record.
class TransactionChangeActions extends ConsumerStatefulWidget {
  const TransactionChangeActions({super.key, required this.transaction});

  final Transaction transaction;

  /// Whether [t] can still be changed at all.
  static bool canChange(Transaction t) =>
      t.status == TransactionStatus.posted && !t.isReversal && !t.isReversed;

  @override
  ConsumerState<TransactionChangeActions> createState() =>
      _TransactionChangeActionsState();
}

class _TransactionChangeActionsState
    extends ConsumerState<TransactionChangeActions> {
  bool _busy = false;
  String? _error;

  Future<void> _reverse() async {
    final messenger = ScaffoldMessenger.of(context);
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => const _ReverseDialog(),
    );
    if (reason == null || !mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(transactionActionsProvider)
          .reverse(
            widget.transaction.id,
            reason: reason.isEmpty ? null : reason,
          );
      messenger.showSnackBar(
        const SnackBar(content: Text('Transaction reversed')),
      );
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.transaction;
    final correctable =
        t.type == TransactionType.income || t.type == TransactionType.expense;
    final error = Theme.of(context).colorScheme.error;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_error != null) ...[
          InlineError(_error!),
          const SizedBox(height: AppSpacing.md),
        ],
        if (correctable) ...[
          OutlinedButton.icon(
            onPressed: _busy
                ? null
                : () => context.push(RoutePaths.correctTransaction(t.id)),
            icon: const Icon(Icons.edit_outlined),
            label: const Text('Correct'),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(
            foregroundColor: error,
            side: BorderSide(color: error),
          ),
          onPressed: _busy ? null : _reverse,
          icon: const Icon(Icons.undo),
          label: const Text('Reverse'),
        ),
      ],
    );
  }
}

/// Confirms a reversal; returns the reason ('' for none), or null.
class _ReverseDialog extends StatefulWidget {
  const _ReverseDialog();

  @override
  State<_ReverseDialog> createState() => _ReverseDialogState();
}

class _ReverseDialogState extends State<_ReverseDialog> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Reverse this transaction?'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Its effect on your balances is undone. It stays in your '
              'records, marked as reversed.',
            ),
            const SizedBox(height: AppSpacing.lg),
            AppTextField(
              label: 'Reason (optional)',
              hint: 'Recorded twice',
              controller: _reason,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: () => Navigator.pop(context, _reason.text.trim()),
          child: const Text('Reverse'),
        ),
      ],
    );
  }
}
