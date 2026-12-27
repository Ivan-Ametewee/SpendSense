import '../../../shared/enums/account_type.dart';
import '../../../shared/models/money.dart';

/// A cash, bank, Mobile Money or savings account (spec §6).
class Account {
  const Account({
    required this.id,
    required this.name,
    required this.type,
    required this.openingBalance,
    required this.isActive,
    this.balance,
  });

  /// Reads the API account view; `balance` is present on list and detail
  /// responses, not on create/update.
  factory Account.fromJson(Map<String, dynamic> json) {
    final currency = json['currency'] as String;
    final balance = json['balance'];
    return Account(
      id: json['id'] as String,
      name: json['name'] as String,
      type: AccountType.fromApi(json['accountType'] as String),
      openingBalance: Money.parse(json['openingBalance'], currency),
      isActive: json['isActive'] as bool,
      balance: balance == null ? null : Money.parse(balance, currency),
    );
  }

  final String id;
  final String name;
  final AccountType type;
  final Money openingBalance;
  final bool isActive;

  /// Server-calculated from posted ledger activity; never computed here.
  final Money? balance;

  String get currency => openingBalance.currency;
}
