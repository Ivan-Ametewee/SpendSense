import '../../../shared/models/money.dart';

/// One projected day (or week/month) of the forecast.
class ForecastPoint {
  const ForecastPoint({
    required this.date,
    required this.balance,
    required this.inflow,
    required this.estimatedInflow,
    required this.outflow,
  });

  factory ForecastPoint.fromJson(Map<String, dynamic> json, String currency) =>
      ForecastPoint(
        date: DateTime.parse(json['date'] as String),
        balance: Money.parse(json['projectedBalance'], currency),
        inflow: Money.parse(json['projectedInflow'], currency),
        estimatedInflow: Money.parse(json['estimatedInflow'], currency),
        outflow: Money.parse(json['projectedOutflow'], currency),
      );

  final DateTime date;
  final Money balance;

  /// All money in; [estimatedInflow] is the part that is only expected.
  final Money inflow;
  final Money estimatedInflow;
  final Money outflow;

  Money get confirmedInflow =>
      Money(inflow.minor - estimatedInflow.minor, inflow.currency);
}

/// What the forecast assumed (12.2.10).
class ForecastAssumptions {
  const ForecastAssumptions({
    required this.includeExpectedIncome,
    required this.includePlannedExpenses,
    required this.minimumIncomeConfidence,
    required this.incomeDelayDays,
    required this.safetyBuffer,
  });

  factory ForecastAssumptions.fromJson(
    Map<String, dynamic> json,
    String currency,
  ) => ForecastAssumptions(
    includeExpectedIncome: json['includeExpectedIncome'] as bool? ?? true,
    includePlannedExpenses: json['includePlannedExpenses'] as bool? ?? true,
    minimumIncomeConfidence:
        json['minimumIncomeConfidence'] as String? ?? 'HIGH',
    incomeDelayDays: (json['incomeDelayDays'] as num?)?.toInt() ?? 0,
    safetyBuffer: Money.parse(json['safetyBuffer'] ?? '0', currency),
  );

  final bool includeExpectedIncome;
  final bool includePlannedExpenses;

  /// LOW, MEDIUM or HIGH.
  final String minimumIncomeConfidence;
  final int incomeDelayDays;
  final Money safetyBuffer;
}

/// Task 12.2.1: a stored, deterministic cash-flow forecast.
class Forecast {
  const Forecast({
    required this.id,
    required this.horizonDays,
    required this.startingBalance,
    required this.lowestBalance,
    required this.shortfallRisk,
    required this.assumptions,
    required this.points,
    this.riskDate,
    this.calculatedAt,
  });

  factory Forecast.fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String;
    final risk = json['riskDate'] as String?;
    final at = json['calculatedAt'] as String?;
    return Forecast(
      id: json['forecastId'] as String,
      horizonDays: (json['horizonDays'] as num).toInt(),
      startingBalance: Money.parse(json['startingBalance'], c),
      lowestBalance: Money.parse(json['lowestProjectedBalance'], c),
      shortfallRisk: json['shortfallRisk'] as bool,
      riskDate: risk == null ? null : DateTime.parse(risk),
      calculatedAt: at == null ? null : DateTime.parse(at),
      assumptions: ForecastAssumptions.fromJson(
        (json['assumptions'] as Map<String, dynamic>?) ?? const {},
        c,
      ),
      points: [
        for (final p in (json['points'] as List?) ?? const [])
          ForecastPoint.fromJson(p as Map<String, dynamic>, c),
      ],
    );
  }

  final String id;
  final int horizonDays;

  /// Today's actual balance; every point after it is projected.
  final Money startingBalance;
  final Money lowestBalance;

  /// Projected to fall below the safety buffer (or zero) on [riskDate].
  final bool shortfallRisk;
  final DateTime? riskDate;
  final DateTime? calculatedAt;
  final ForecastAssumptions assumptions;

  /// Empty for history summaries.
  final List<ForecastPoint> points;
}

/// Task 12.2.7: a spending guideline from the forecast, not a promise.
class Allowance {
  const Allowance({required this.status, this.amount, this.nextCriticalDate});

  factory Allowance.fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String;
    final a = json['recommendedAmount'];
    final d = json['nextCriticalDate'] as String?;
    return Allowance(
      status: json['calculationStatus'] as String,
      amount: a == null ? null : Money.parse(a, c),
      nextCriticalDate: d == null ? null : DateTime.parse(d),
    );
  }

  /// VALID, NO_DISCRETIONARY_FUNDS or INSUFFICIENT_DATA.
  final String status;
  final Money? amount;
  final DateTime? nextCriticalDate;

  bool get insufficientData => status == 'INSUFFICIENT_DATA';
}
