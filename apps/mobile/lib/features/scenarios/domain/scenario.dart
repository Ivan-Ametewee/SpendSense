import '../../../core/utils/ids.dart';
import '../../../shared/models/money.dart';

/// Task 12.3.1: one hypothetical change. Nothing here is ever recorded.
sealed class WhatIf {
  const WhatIf();

  /// The API's scenario event (spec §17).
  Map<String, Object?> toJson();

  /// How the change reads in a list.
  String get title;

  static WhatIf? fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String?;
    final d = json['eventDate'] as String?;
    switch (json['type']) {
      case 'ONE_TIME_EXPENSE' when c != null && d != null:
        return WhatIfExpense(
          Money.parse(json['amount'], c),
          DateTime.parse(d),
          label: (json['parameters'] as Map?)?['label'] as String?,
        );
      case 'ONE_TIME_INCOME' when c != null && d != null:
        return WhatIfIncome(
          Money.parse(json['amount'], c),
          DateTime.parse(d),
          label: (json['parameters'] as Map?)?['label'] as String?,
        );
      case 'INCOME_DELAY':
        final p = json['parameters'] as Map<String, dynamic>? ?? const {};
        return WhatIfDelay(
          expectedIncomeId: p['expectedIncomeId'] as String,
          days: (json['delayDays'] as num).toInt(),
          label: p['label'] as String?,
        );
    }
    return null;
  }
}

/// Task 12.3.5: a purchase or bill that isn't planned.
class WhatIfExpense extends WhatIf {
  const WhatIfExpense(this.amount, this.date, {this.label});

  final Money amount;
  final DateTime date;
  final String? label;

  @override
  String get title => label ?? 'Spend';

  @override
  Map<String, Object?> toJson() => {
    'type': 'ONE_TIME_EXPENSE',
    'amount': '${amount.minor}',
    'currency': amount.currency,
    'eventDate': dateOnly(date),
    if (label != null) 'parameters': {'label': label},
  };
}

/// Task 12.3.6: money that might come in.
class WhatIfIncome extends WhatIf {
  const WhatIfIncome(this.amount, this.date, {this.label});

  final Money amount;
  final DateTime date;
  final String? label;

  @override
  String get title => label ?? 'Extra income';

  @override
  Map<String, Object?> toJson() => {
    'type': 'ONE_TIME_INCOME',
    'amount': '${amount.minor}',
    'currency': amount.currency,
    'eventDate': dateOnly(date),
    if (label != null) 'parameters': {'label': label},
  };
}

/// Task 12.3.7: expected income arriving [days] late.
class WhatIfDelay extends WhatIf {
  const WhatIfDelay({
    required this.expectedIncomeId,
    required this.days,
    this.label,
  });

  final String expectedIncomeId;
  final int days;

  /// The expected income's name, for display.
  final String? label;

  @override
  String get title => '${label ?? 'Income'} arrives $days days late';

  @override
  Map<String, Object?> toJson() => {
    'type': 'INCOME_DELAY',
    'delayDays': days,
    'parameters': {'expectedIncomeId': expectedIncomeId, 'label': ?label},
  };
}

/// One day of the comparison.
class ComparisonPoint {
  const ComparisonPoint(this.date, this.baseline, this.scenario);

  final DateTime date;
  final Money baseline;
  final Money scenario;
}

/// Task 12.3.9: the real outlook beside the what-if one.
class ScenarioResult {
  const ScenarioResult({
    required this.scenarioId,
    required this.horizonDays,
    required this.baselineLowest,
    required this.scenarioLowest,
    required this.difference,
    required this.bufferBreached,
    required this.assumptions,
    required this.points,
    this.baselineRiskDate,
    this.scenarioRiskDate,
  });

  factory ScenarioResult.fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String;
    DateTime? day(String k) {
      final v = json[k] as String?;
      return v == null ? null : DateTime.parse(v);
    }

    return ScenarioResult(
      scenarioId: json['scenarioId'] as String,
      horizonDays: (json['horizonDays'] as num).toInt(),
      baselineLowest: Money.parse(json['baselineMinimumBalance'], c),
      scenarioLowest: Money.parse(json['scenarioMinimumBalance'], c),
      difference: Money.parse(json['difference'], c),
      bufferBreached: json['safetyBufferBreached'] as bool,
      baselineRiskDate: day('baselineRiskDate'),
      scenarioRiskDate: day('scenarioRiskDate'),
      assumptions: [
        for (final a in (json['assumptions'] as List?) ?? const []) '$a',
      ],
      points: [
        for (final p in (json['points'] as List?) ?? const [])
          ComparisonPoint(
            DateTime.parse((p as Map)['date'] as String),
            Money.parse(p['baselineBalance'], c),
            Money.parse(p['scenarioBalance'], c),
          ),
      ],
    );
  }

  final String scenarioId;
  final int horizonDays;
  final Money baselineLowest;
  final Money scenarioLowest;

  /// Scenario minus baseline lowest balance.
  final Money difference;
  final bool bufferBreached;
  final DateTime? baselineRiskDate;
  final DateTime? scenarioRiskDate;
  final List<String> assumptions;
  final List<ComparisonPoint> points;
}

/// Task 12.3.11: a what-if kept for later.
class SavedScenario {
  const SavedScenario({
    required this.id,
    required this.name,
    required this.events,
  });

  factory SavedScenario.fromJson(Map<String, dynamic> json) => SavedScenario(
    id: json['scenarioId'] as String,
    name: json['name'] as String,
    events: [
      for (final e in (json['events'] as List?) ?? const [])
        ?WhatIf.fromJson(e as Map<String, dynamic>),
    ],
  );

  final String id;
  final String name;
  final List<WhatIf> events;
}
