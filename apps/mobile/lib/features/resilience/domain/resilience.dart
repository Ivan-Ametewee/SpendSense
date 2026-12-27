import '../../../shared/models/money.dart';

/// One indicator as the server worked it out, with its formula.
class IndicatorDetail {
  const IndicatorDetail({
    required this.status,
    required this.formula,
    this.value,
    this.reason,
  });

  factory IndicatorDetail.fromJson(Map<String, dynamic> json) =>
      IndicatorDetail(
        status: json['status'] as String,
        value: (json['value'] as num?)?.toDouble(),
        formula: json['formula'] as String? ?? '',
        reason: json['reason'] as String?,
      );

  /// e.g. COVERED, HIGH, STABLE, or UNAVAILABLE.
  final String status;
  final double? value;
  final String formula;

  /// Why it couldn't be worked out, when UNAVAILABLE.
  final String? reason;

  bool get unavailable => status == 'UNAVAILABLE';
}

/// Task 12.4.4: resilience indicators (spec §19). None is a score of the
/// person.
class Resilience {
  const Resilience({
    required this.indicators,
    required this.recommendations,
    required this.safetyBuffer,
    this.availableFunds,
    this.calculatedAt,
  });

  factory Resilience.fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String;
    final details = json['details'] as Map<String, dynamic>? ?? const {};
    final available = json['availableLiquidFunds'];
    final at = json['calculatedAt'] as String?;
    return Resilience(
      indicators: {
        for (final e in details.entries)
          e.key: IndicatorDetail.fromJson(e.value as Map<String, dynamic>),
      },
      recommendations: [
        for (final r in (json['recommendations'] as List?) ?? const [])
          '${(r as Map)['message']}',
      ],
      safetyBuffer: Money.parse(json['safetyBuffer'] ?? '0', c),
      availableFunds: available == null ? null : Money.parse(available, c),
      calculatedAt: at == null ? null : DateTime.parse(at),
    );
  }

  /// Keyed by the API name, e.g. upcomingObligationCoverage.
  final Map<String, IndicatorDetail> indicators;
  final List<String> recommendations;
  final Money safetyBuffer;

  /// Liquid money left after the next 30 days' bills; null without accounts.
  final Money? availableFunds;
  final DateTime? calculatedAt;

  IndicatorDetail? get obligations => indicators['upcomingObligationCoverage'];
  IndicatorDetail? get emergencyFund =>
      indicators['emergencyFundCoverageMonths'];
  IndicatorDetail? get incomeReliability => indicators['incomeReliability'];
  IndicatorDetail? get debtPressure => indicators['debtPressure'];
  IndicatorDetail? get cashFlow => indicators['cashFlowStability'];
}
