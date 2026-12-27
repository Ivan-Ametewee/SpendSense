import '../../../shared/models/money.dart';

/// How sure the user is that expected income will arrive.
enum IncomeConfidence {
  low('LOW', 'Not sure'),
  medium('MEDIUM', 'Likely'),
  high('HIGH', 'Certain');

  const IncomeConfidence(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static IncomeConfidence fromApi(String v) =>
      values.firstWhere((c) => c.apiValue == v, orElse: () => medium);
}

/// Where expected income is in its life.
enum IncomeStatus {
  expected('EXPECTED', 'Expected'),
  confirmed('CONFIRMED', 'Confirmed'),
  delayed('DELAYED', 'Delayed'),
  received('RECEIVED', 'Received'),
  cancelled('CANCELLED', 'Cancelled');

  const IncomeStatus(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static IncomeStatus fromApi(String v) =>
      values.firstWhere((s) => s.apiValue == v, orElse: () => expected);

  bool get isOpen => this == expected || this == confirmed || this == delayed;
}

/// Task 11.4.1: income the user expects but hasn't received yet. It
/// changes no balance until its receipt is confirmed.
class ExpectedIncome {
  const ExpectedIncome({
    required this.id,
    required this.amount,
    required this.expectedDate,
    required this.confidence,
    required this.status,
    this.notes,
    this.receivedAmount,
    this.receivedTransactionId,
  });

  factory ExpectedIncome.fromJson(Map<String, dynamic> json) {
    final currency = json['currency'] as String;
    final received = json['receivedAmount'];
    return ExpectedIncome(
      id: json['id'] as String,
      amount: Money.parse(json['amount'], currency),
      expectedDate: DateTime.parse(json['expectedDate'] as String),
      confidence: IncomeConfidence.fromApi(json['confidence'] as String),
      status: IncomeStatus.fromApi(json['status'] as String),
      notes: json['notes'] as String?,
      receivedAmount: received == null ? null : Money.parse(received, currency),
      receivedTransactionId: json['receivedTransactionId'] as String?,
    );
  }

  final String id;
  final Money amount;

  /// A calendar day (no time of day).
  final DateTime expectedDate;
  final IncomeConfidence confidence;
  final IncomeStatus status;
  final String? notes;
  final Money? receivedAmount;
  final String? receivedTransactionId;

  /// What the user called it, or a plain fallback.
  String get title {
    final n = notes?.trim();
    return n == null || n.isEmpty ? 'Expected income' : n;
  }

  /// Open and its day has passed (local calendar).
  bool isLate(DateTime now) =>
      status.isOpen &&
      expectedDate.isBefore(DateTime(now.year, now.month, now.day));
}
