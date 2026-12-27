import '../../../shared/models/money.dart';

/// Task 13.1.1: a coach conversation.
class Conversation {
  const Conversation({required this.id, this.title, this.updatedAt});

  factory Conversation.fromJson(Map<String, dynamic> json) => Conversation(
    id: json['conversationId'] as String,
    title: json['title'] as String?,
    updatedAt: DateTime.tryParse('${json['updatedAt']}'),
  );

  final String id;
  final String? title;
  final DateTime? updatedAt;
}

/// How sure a figure is (13.2.2), from the server.
enum FactKind {
  recorded,
  projected,
  estimated,
  hypothetical;

  static FactKind parse(String? v) => switch (v) {
    'PROJECTED' => projected,
    'ESTIMATED' => estimated,
    'HYPOTHETICAL' => hypothetical,
    _ => recorded,
  };
}

/// Task 13.2.1: one verified figure from SpendSense's own calculations.
/// The coach may only use these; they are shown beside its words.
class SupportingFact {
  const SupportingFact(this.label, this.value, this.kind);

  factory SupportingFact.fromJson(Map<String, dynamic> json) => SupportingFact(
    json['label'] as String,
    '${json['value']}',
    FactKind.parse(json['kind'] as String?),
  );

  final String label;

  /// Already formatted by the server, e.g. "GHS 800.00".
  final String value;
  final FactKind kind;
}

/// The calculation behind an answer (13.2.3, 13.2.4), to open in full.
sealed class ResultReference {
  const ResultReference();

  static ResultReference? fromJson(Map<String, dynamic>? json) {
    if (json == null) return null;
    final c = json['currency'] as String?;
    Money? money(String k) =>
        json[k] == null || c == null ? null : Money.parse(json[k], c);
    final risk =
        json[json['type'] == 'SCENARIO' ? 'scenarioRiskDate' : 'riskDate'];
    final riskDate = risk == null ? null : DateTime.tryParse('$risk');
    return switch (json['type']) {
      'FORECAST' => ForecastReference(
        lowest: money('lowestProjectedBalance'),
        shortfall: json['shortfallRisk'] == true,
        riskDate: riskDate,
      ),
      'SCENARIO' => ScenarioReference(
        lowest: money('scenarioMinimumBalance'),
        difference: money('difference'),
        riskDate: riskDate,
      ),
      'AFFORDABILITY' => AffordabilityReference(
        status: '${json['status']}',
        purchase: money('purchaseAmount'),
      ),
      _ => null,
    };
  }
}

class ForecastReference extends ResultReference {
  const ForecastReference({this.lowest, this.shortfall = false, this.riskDate});

  final Money? lowest;
  final bool shortfall;
  final DateTime? riskDate;
}

class ScenarioReference extends ResultReference {
  const ScenarioReference({this.lowest, this.difference, this.riskDate});

  final Money? lowest;
  final Money? difference;
  final DateTime? riskDate;
}

class AffordabilityReference extends ResultReference {
  const AffordabilityReference({required this.status, this.purchase});

  final String status;
  final Money? purchase;
}

enum MessageRole { user, assistant }

/// Task 13.1.2: one message. Assistant replies carry the figures and
/// result behind them.
class CoachMessage {
  const CoachMessage({
    required this.id,
    required this.role,
    required this.text,
    this.facts = const [],
    this.followUps = const [],
    this.reference,
    this.needsMoreInfo = false,
    this.failed = false,
  });

  factory CoachMessage.fromJson(Map<String, dynamic> json) => CoachMessage(
    id: json['messageId'] as String,
    role: json['role'] == 'USER' ? MessageRole.user : MessageRole.assistant,
    text: json['content'] as String,
    facts: _facts(json['supportingFacts']),
    reference: ResultReference.fromJson(
      json['financialResult'] as Map<String, dynamic>?,
    ),
    needsMoreInfo: json['type'] == 'CLARIFICATION',
  );

  /// The reply to POST /ai-coach/chat.
  factory CoachMessage.fromChat(Map<String, dynamic> json) => CoachMessage(
    id: json['messageId'] as String,
    role: MessageRole.assistant,
    text: (json['response'] as Map)['text'] as String,
    facts: _facts(json['supportingFacts']),
    followUps: [
      for (final q in (json['followUpQuestions'] as List?) ?? const []) '$q',
    ],
    reference: ResultReference.fromJson(
      json['financialResult'] as Map<String, dynamic>?,
    ),
    needsMoreInfo: json['requiresMoreInformation'] == true,
  );

  final String id;
  final MessageRole role;
  final String text;
  final List<SupportingFact> facts;
  final List<String> followUps;
  final ResultReference? reference;
  final bool needsMoreInfo;

  /// A question of the user's that didn't get through (13.1.13).
  final bool failed;

  bool get isUser => role == MessageRole.user;

  CoachMessage copyWith({bool? failed}) => CoachMessage(
    id: id,
    role: role,
    text: text,
    facts: facts,
    followUps: followUps,
    reference: reference,
    needsMoreInfo: needsMoreInfo,
    failed: failed ?? this.failed,
  );

  static List<SupportingFact> _facts(Object? list) => [
    for (final f in (list as List?) ?? const [])
      SupportingFact.fromJson(f as Map<String, dynamic>),
  ];
}
