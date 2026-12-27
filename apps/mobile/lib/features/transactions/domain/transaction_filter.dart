import 'transaction.dart';

/// Filters for the transaction list (spec §8.2). Dates are calendar days.
class TransactionFilter {
  const TransactionFilter({
    this.type,
    this.accountId,
    this.categoryId,
    this.startDate,
    this.endDate,
  });

  final TransactionType? type;
  final String? accountId;
  final String? categoryId;
  final DateTime? startDate;
  final DateTime? endDate;

  /// A copy; pass a function to set a field, including to null.
  TransactionFilter copyWith({
    TransactionType? Function()? type,
    String? Function()? accountId,
    DateTime? Function()? startDate,
    DateTime? Function()? endDate,
  }) => TransactionFilter(
    type: type == null ? this.type : type(),
    accountId: accountId == null ? this.accountId : accountId(),
    categoryId: categoryId,
    startDate: startDate == null ? this.startDate : startDate(),
    endDate: endDate == null ? this.endDate : endDate(),
  );

  bool get isEmpty =>
      type == null &&
      accountId == null &&
      categoryId == null &&
      startDate == null &&
      endDate == null;

  @override
  bool operator ==(Object other) =>
      other is TransactionFilter &&
      other.type == type &&
      other.accountId == accountId &&
      other.categoryId == categoryId &&
      other.startDate == startDate &&
      other.endDate == endDate;

  @override
  int get hashCode =>
      Object.hash(type, accountId, categoryId, startDate, endDate);
}

/// What the user entered for an income or expense.
class NewTransaction {
  const NewTransaction({
    required this.type,
    required this.accountId,
    required this.amountMinor,
    required this.currency,
    required this.date,
    this.categoryId,
    this.description,
  });

  /// [TransactionType.income] or [TransactionType.expense].
  final TransactionType type;
  final String accountId;
  final int amountMinor;
  final String currency;
  final DateTime date;
  final String? categoryId;
  final String? description;
}
