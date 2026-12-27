import '../../../shared/models/money.dart';

enum TransactionType {
  income('INCOME'),
  expense('EXPENSE'),
  transfer('TRANSFER'),
  adjustment('ADJUSTMENT');

  const TransactionType(this.apiValue);
  final String apiValue;

  static TransactionType fromApi(String v) =>
      values.firstWhere((t) => t.apiValue == v, orElse: () => adjustment);
}

enum TransactionStatus {
  draft('DRAFT'),
  posted('POSTED'),
  reversed('REVERSED'),
  voided('VOIDED');

  const TransactionStatus(this.apiValue);
  final String apiValue;

  static TransactionStatus fromApi(String v) =>
      values.firstWhere((s) => s.apiValue == v, orElse: () => posted);
}

/// Which way the money moved, for display.
enum MoneyFlow { moneyIn, moneyOut, moved }

/// A recorded transaction (spec §8).
class Transaction {
  const Transaction({
    required this.id,
    required this.accountId,
    required this.type,
    required this.status,
    required this.amount,
    required this.transactionDate,
    this.destinationAccountId,
    this.categoryId,
    this.description,
    this.reversedById,
    this.reversalOfId,
  });

  factory Transaction.fromJson(Map<String, dynamic> json) => Transaction(
    id: json['id'] as String,
    accountId: json['accountId'] as String,
    destinationAccountId: json['destinationAccountId'] as String?,
    categoryId: json['categoryId'] as String?,
    type: TransactionType.fromApi(json['type'] as String),
    status: TransactionStatus.fromApi(json['status'] as String),
    amount: Money.parse(json['amount'], json['currency'] as String),
    description: json['description'] as String?,
    transactionDate: DateTime.parse(json['transactionDate'] as String),
    reversedById: json['reversedByTransactionId'] as String?,
    reversalOfId: json['reversalOfTransactionId'] as String?,
  );

  final String id;
  final String accountId;

  /// Transfers only: where the money went.
  final String? destinationAccountId;
  final String? categoryId;
  final TransactionType type;
  final TransactionStatus status;

  /// Always positive; [flow] says which way it moved.
  final Money amount;
  final String? description;
  final DateTime transactionDate;

  /// Set when this was reversed: the reversing transaction.
  final String? reversedById;

  /// Set when this is a reversal: the transaction it cancels.
  final String? reversalOfId;

  bool get isReversal => reversalOfId != null;
  bool get isReversed => status == TransactionStatus.reversed;

  /// Income is money in and expenses money out; a reversal flips that
  /// (a reversed expense is money back). Transfers just move money.
  MoneyFlow get flow => switch (type) {
    TransactionType.transfer || TransactionType.adjustment => MoneyFlow.moved,
    TransactionType.income =>
      isReversal ? MoneyFlow.moneyOut : MoneyFlow.moneyIn,
    TransactionType.expense =>
      isReversal ? MoneyFlow.moneyIn : MoneyFlow.moneyOut,
  };
}
