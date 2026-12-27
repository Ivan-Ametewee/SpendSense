import '../../../shared/models/money.dart';

/// Which way a debt runs.
enum DebtKind {
  owed('MONEY_OWED'),
  lent('MONEY_LENT');

  const DebtKind(this.apiValue);
  final String apiValue;

  static DebtKind fromApi(String v) => v == 'MONEY_LENT' ? lent : owed;
}

/// Task 11.6.5: money the user owes, or is owed. The outstanding amount
/// and status follow the recorded payments (server-side).
class Debt {
  const Debt({
    required this.id,
    required this.name,
    required this.kind,
    required this.principal,
    required this.outstanding,
    required this.status,
    this.dueDate,
  });

  factory Debt.fromJson(Map<String, dynamic> json) {
    final currency = json['currency'] as String;
    final due = json['dueDate'] as String?;
    return Debt(
      id: json['id'] as String,
      name: json['name'] as String,
      kind: DebtKind.fromApi(json['type'] as String),
      principal: Money.parse(json['principalAmount'], currency),
      outstanding: Money.parse(json['outstandingAmount'], currency),
      status: json['status'] as String,
      dueDate: due == null ? null : DateTime.parse(due),
    );
  }

  final String id;
  final String name;
  final DebtKind kind;
  final Money principal;
  final Money outstanding;

  /// ACTIVE, PARTIALLY_PAID, SETTLED or CANCELLED.
  final String status;
  final DateTime? dueDate;

  bool get isOpen => status == 'ACTIVE' || status == 'PARTIALLY_PAID';
}
