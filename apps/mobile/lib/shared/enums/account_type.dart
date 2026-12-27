import 'package:flutter/material.dart';

/// Financial account kinds (backend AccountType).
enum AccountType {
  mobileMoney('MOBILE_MONEY', 'Mobile Money', Icons.phone_android_outlined),
  cash('CASH', 'Cash', Icons.payments_outlined),
  bank('BANK', 'Bank account', Icons.account_balance_outlined),
  savings('SAVINGS', 'Savings', Icons.savings_outlined),
  other('OTHER', 'Other', Icons.account_balance_wallet_outlined);

  const AccountType(this.apiValue, this.label, this.icon);

  final String apiValue;
  final String label;
  final IconData icon;

  static AccountType fromApi(String value) =>
      values.firstWhere((t) => t.apiValue == value, orElse: () => other);
}
