import 'package:flutter/material.dart';

import '../../../../shared/widgets/money_text.dart';
import '../../domain/transaction.dart';

/// Display helpers shared by the list and details.
extension TransactionDisplay on Transaction {
  IconData get icon => switch (flow) {
    MoneyFlow.moved => Icons.swap_horiz,
    MoneyFlow.moneyIn => Icons.south_west,
    MoneyFlow.moneyOut => Icons.north_east,
  };

  String get typeLabel => switch (type) {
    TransactionType.income => 'Income',
    TransactionType.expense => 'Expense',
    TransactionType.transfer => 'Transfer',
    TransactionType.adjustment => 'Adjustment',
  };

  /// What the row is called: the description, else the kind.
  String get title {
    final d = description?.trim();
    if (d != null && d.isNotEmpty) return d;
    return isReversal ? 'Reversal' : typeLabel;
  }

  MoneyTone get tone => switch (flow) {
    MoneyFlow.moneyIn => MoneyTone.income,
    MoneyFlow.moneyOut => MoneyTone.expense,
    MoneyFlow.moved => MoneyTone.balance,
  };
}

/// The account a row names: its account, or a transfer's "From → To".
String accountLabel(Transaction t, Map<String, String> names) {
  final from = names[t.accountId] ?? 'Account';
  final to = t.destinationAccountId;
  return to == null ? from : '$from → ${names[to] ?? 'Account'}';
}

/// One transaction row: kind icon, title, account, signed amount.
class TransactionTile extends StatelessWidget {
  const TransactionTile({
    super.key,
    required this.transaction,
    required this.accountName,
    this.onTap,
  });

  final Transaction transaction;

  /// The account's name, or a transfer's "From → To".
  final String accountName;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final t = transaction;
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final note = t.isReversed
        ? 'Reversed'
        : t.isReversal
        ? 'Reversal'
        : null;
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        backgroundColor: scheme.surfaceContainerHighest,
        foregroundColor: scheme.onSurfaceVariant,
        child: Icon(t.icon),
      ),
      title: Text(
        t.title,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: t.isReversed
            ? const TextStyle(decoration: TextDecoration.lineThrough)
            : null,
      ),
      subtitle: Text(
        note == null ? accountName : '$accountName · $note',
        maxLines: 2,
        overflow: TextOverflow.ellipsis,
      ),
      trailing: Opacity(
        opacity: t.isReversed ? 0.6 : 1,
        child: MoneyText(
          t.amount,
          tone: t.tone,
          style: theme.textTheme.titleMedium,
        ),
      ),
    );
  }
}
