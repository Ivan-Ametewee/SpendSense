import '../../../shared/models/money.dart';

/// Task 11.6.1: something the user is saving towards. Progress is
/// computed by the server from posted contributions.
class SavingsGoal {
  const SavingsGoal({
    required this.id,
    required this.name,
    required this.target,
    required this.saved,
    required this.remaining,
    required this.percent,
    required this.achieved,
    required this.isActive,
    this.targetDate,
  });

  factory SavingsGoal.fromJson(Map<String, dynamic> json) {
    final currency = json['currency'] as String;
    final p = json['progress'] as Map<String, dynamic>;
    final date = json['targetDate'] as String?;
    return SavingsGoal(
      id: json['id'] as String,
      name: json['name'] as String,
      target: Money.parse(json['targetAmount'], currency),
      targetDate: date == null ? null : DateTime.parse(date),
      isActive: json['status'] == 'ACTIVE',
      saved: Money.parse(p['savedAmount'], currency),
      remaining: Money.parse(p['remainingAmount'], currency),
      percent: (p['percentComplete'] as num).toInt(),
      achieved: p['achieved'] as bool,
    );
  }

  final String id;
  final String name;
  final Money target;
  final DateTime? targetDate;
  final bool isActive;
  final Money saved;
  final Money remaining;

  /// Whole percent, rounded down by the server (99.9% is 99).
  final int percent;
  final bool achieved;
}
