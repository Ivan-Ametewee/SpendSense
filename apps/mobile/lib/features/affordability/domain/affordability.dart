import '../../../shared/models/money.dart';

enum AffordabilityStatus {
  comfortable('COMFORTABLE', 'Comfortable'),
  caution('POSSIBLE_WITH_CAUTION', 'Possible with caution'),
  notRecommended('NOT_RECOMMENDED', 'Not recommended'),
  needInfo('INSUFFICIENT_INFORMATION', 'Need more information');

  const AffordabilityStatus(this.apiValue, this.label);

  final String apiValue;
  final String label;

  static AffordabilityStatus parse(String v) =>
      values.firstWhere((s) => s.apiValue == v, orElse: () => needInfo);
}

/// A bill or repayment the purchase would affect.
class Obligation {
  const Obligation(this.name, this.amount, this.dueDate);

  factory Obligation.fromJson(Map<String, dynamic> json, String currency) =>
      Obligation(
        json['name'] as String,
        Money.parse(json['amount'], currency),
        DateTime.parse(json['dueDate'] as String),
      );

  final String name;
  final Money amount;
  final DateTime dueDate;
}

/// Task 12.4.3: the server's assessment of one purchase (spec §18).
class AffordabilityAssessment {
  const AffordabilityAssessment({
    required this.status,
    required this.purchase,
    required this.availableNow,
    required this.afterPurchase,
    required this.lowest,
    required this.lowestDate,
    required this.safetyBuffer,
    required this.uncovered,
    required this.explanations,
    this.nextObligation,
  });

  factory AffordabilityAssessment.fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String;
    final next = json['nextCriticalObligation'] as Map<String, dynamic>?;
    return AffordabilityAssessment(
      status: AffordabilityStatus.parse(json['status'] as String),
      purchase: Money.parse(json['purchaseAmount'], c),
      availableNow: Money.parse(json['currentAvailableFunds'], c),
      afterPurchase: Money.parse(json['projectedPostPurchaseBalance'], c),
      lowest: Money.parse(json['lowestProjectedBalance'], c),
      lowestDate: DateTime.parse(json['lowestBalanceDate'] as String),
      safetyBuffer: Money.parse(json['safetyBuffer'], c),
      nextObligation: next == null ? null : Obligation.fromJson(next, c),
      uncovered: [
        for (final o in (json['uncoveredObligations'] as List?) ?? const [])
          Obligation.fromJson(o as Map<String, dynamic>, c),
      ],
      explanations: [
        for (final e in (json['explanations'] as List?) ?? const []) '$e',
      ],
    );
  }

  final AffordabilityStatus status;
  final Money purchase;
  final Money availableNow;
  final Money afterPurchase;
  final Money lowest;
  final DateTime lowestDate;
  final Money safetyBuffer;
  final Obligation? nextObligation;

  /// Bills or repayments that would be left without the money for them.
  final List<Obligation> uncovered;
  final List<String> explanations;
}
