import 'package:flutter/material.dart';

import '../../../../shared/widgets/money_text.dart';
import '../../domain/account.dart';

/// One account row: kind icon, name and type, server balance.
class AccountTile extends StatelessWidget {
  const AccountTile({super.key, required this.account, this.onTap});

  final Account account;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final balance = account.balance;
    return ListTile(
      onTap: onTap,
      leading: CircleAvatar(
        backgroundColor: scheme.primaryContainer,
        foregroundColor: scheme.onPrimaryContainer,
        child: Icon(account.type.icon),
      ),
      title: Text(account.name),
      subtitle: Text(
        account.isActive
            ? account.type.label
            : '${account.type.label} · Archived',
      ),
      trailing: balance == null
          ? null
          : MoneyText(balance, style: Theme.of(context).textTheme.titleMedium),
    );
  }
}
