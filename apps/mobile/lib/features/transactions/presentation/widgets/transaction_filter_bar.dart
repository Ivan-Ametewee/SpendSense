import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../accounts/domain/account.dart';
import '../../domain/transaction.dart';
import '../../domain/transaction_filter.dart';

/// Task 11.2.13: kind, account and date filters as one scrollable row.
class TransactionFilterBar extends StatelessWidget {
  const TransactionFilterBar({
    super.key,
    required this.filter,
    required this.accounts,
    required this.onChanged,
  });

  final TransactionFilter filter;
  final List<Account> accounts;
  final ValueChanged<TransactionFilter> onChanged;

  static const _kinds = <(String, TransactionType?)>[
    ('All', null),
    ('Income', TransactionType.income),
    ('Expense', TransactionType.expense),
    ('Transfer', TransactionType.transfer),
  ];

  Future<void> _pickAccount(BuildContext context) async {
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              title: const Text('All accounts'),
              selected: filter.accountId == null,
              onTap: () => Navigator.pop(context, ''),
            ),
            for (final a in accounts)
              ListTile(
                leading: Icon(a.type.icon),
                title: Text(a.name),
                selected: a.id == filter.accountId,
                onTap: () => Navigator.pop(context, a.id),
              ),
          ],
        ),
      ),
    );
    if (picked == null) return;
    onChanged(filter.copyWith(accountId: () => picked.isEmpty ? null : picked));
  }

  Future<void> _pickDates(BuildContext context) async {
    final now = DateTime.now();
    final start = filter.startDate;
    final end = filter.endDate;
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(now.year - 5),
      lastDate: now,
      initialDateRange: start != null && end != null
          ? DateTimeRange(start: start, end: end)
          : null,
    );
    if (range == null) return;
    onChanged(
      filter.copyWith(startDate: () => range.start, endDate: () => range.end),
    );
  }

  @override
  Widget build(BuildContext context) {
    final accountName = accounts
        .where((a) => a.id == filter.accountId)
        .map((a) => a.name)
        .firstOrNull;
    final start = filter.startDate;
    final end = filter.endDate;
    final dates = start == null || end == null
        ? null
        : DateFormatter.sameDay(start, end)
        ? DateFormatter.date(start)
        : '${DateFormatter.date(start)} – ${DateFormatter.date(end)}';
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: AppSpacing.screen.copyWith(
        top: AppSpacing.sm,
        bottom: AppSpacing.sm,
      ),
      child: Row(
        children: [
          for (final (label, type) in _kinds) ...[
            ChoiceChip(
              label: Text(label),
              selected: filter.type == type,
              onSelected: (_) => onChanged(filter.copyWith(type: () => type)),
            ),
            const SizedBox(width: AppSpacing.sm),
          ],
          FilterChip(
            avatar: const Icon(Icons.account_balance_wallet_outlined, size: 18),
            label: Text(accountName ?? 'Any account'),
            selected: accountName != null,
            onSelected: (_) => _pickAccount(context),
          ),
          const SizedBox(width: AppSpacing.sm),
          FilterChip(
            avatar: const Icon(Icons.date_range_outlined, size: 18),
            label: Text(dates ?? 'Any date'),
            selected: dates != null,
            onSelected: (_) => _pickDates(context),
          ),
          if (!filter.isEmpty) ...[
            const SizedBox(width: AppSpacing.sm),
            TextButton(
              onPressed: () => onChanged(const TransactionFilter()),
              child: const Text('Clear'),
            ),
          ],
        ],
      ),
    );
  }
}
