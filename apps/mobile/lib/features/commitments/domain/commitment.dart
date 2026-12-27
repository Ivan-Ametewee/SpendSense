import '../../../shared/models/money.dart';

/// How often a commitment repeats (11.5.5). CUSTOM isn't offered.
enum Recurrence {
  oneTime('ONE_TIME', 'One time'),
  daily('DAILY', 'Daily'),
  weekly('WEEKLY', 'Weekly'),
  biweekly('BIWEEKLY', 'Every 2 weeks'),
  monthly('MONTHLY', 'Monthly'),
  quarterly('QUARTERLY', 'Every 3 months'),
  yearly('YEARLY', 'Yearly');

  const Recurrence(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static Recurrence fromApi(String v) =>
      values.firstWhere((r) => r.apiValue == v, orElse: () => oneTime);
}

enum CommitmentStatus {
  active('ACTIVE', 'Active'),
  paused('PAUSED', 'Paused'),
  completed('COMPLETED', 'Completed'),
  cancelled('CANCELLED', 'Cancelled');

  const CommitmentStatus(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static CommitmentStatus fromApi(String v) =>
      values.firstWhere((s) => s.apiValue == v, orElse: () => active);
}

/// Task 11.5.1: a bill or other regular payment.
class Commitment {
  const Commitment({
    required this.id,
    required this.name,
    required this.amount,
    required this.recurrence,
    required this.status,
    required this.isMandatory,
    required this.nextDueDate,
  });

  factory Commitment.fromJson(Map<String, dynamic> json) => Commitment(
    id: json['id'] as String,
    name: json['name'] as String,
    amount: Money.parse(json['amount'], json['currency'] as String),
    recurrence: Recurrence.fromApi(json['frequency'] as String),
    status: CommitmentStatus.fromApi(json['status'] as String),
    isMandatory: json['isMandatory'] as bool,
    nextDueDate: DateTime.parse(json['nextDueDate'] as String),
  );

  final String id;
  final String name;
  final Money amount;
  final Recurrence recurrence;
  final CommitmentStatus status;
  final bool isMandatory;

  /// A calendar day.
  final DateTime nextDueDate;
}

/// One due occurrence of a commitment (a scheduled event).
class BillDue {
  const BillDue({
    required this.id,
    required this.name,
    required this.amount,
    required this.dueDate,
    required this.status,
    this.commitmentId,
    this.isExpense = true,
  });

  factory BillDue.fromJson(Map<String, dynamic> json) => BillDue(
    id: json['id'] as String,
    commitmentId: json['commitmentId'] as String?,
    name: (json['name'] as String?) ?? 'Bill',
    amount: Money.parse(json['amount'], json['currency'] as String),
    dueDate: DateTime.parse(json['dueDate'] as String),
    status: json['status'] as String,
    isExpense: json['type'] == 'EXPENSE',
  );

  final String id;
  final String? commitmentId;
  final String name;
  final Money amount;

  /// A calendar day.
  final DateTime dueDate;
  final String status;

  /// Only expenses can be paid; income events belong to expected income.
  final bool isExpense;

  bool isOverdue(DateTime now) =>
      status == 'OVERDUE' ||
      dueDate.isBefore(DateTime(now.year, now.month, now.day));
}
