import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/scenario.dart';

/// Task 12.3.2: scenarios (spec §17). Simulating never changes records.
abstract interface class ScenarioRepository {
  /// 12.3.8: calculates without keeping the scenario.
  Future<ScenarioResult> simulate(List<WhatIf> events);

  /// Keeps it under [name] (12.3.11).
  Future<SavedScenario> save(String name, List<WhatIf> events);

  Future<List<SavedScenario>> saved();

  /// Recalculates a saved scenario against today's records.
  Future<ScenarioResult> recalculate(String id);

  Future<void> delete(String id);
}

class ApiScenarioRepository implements ScenarioRepository {
  ApiScenarioRepository(this._api);

  final ApiClient _api;

  Map<String, Object?> _body(String name, List<WhatIf> events) => {
    'name': name,
    'horizonDays': 30,
    'events': [for (final e in events) e.toJson()],
  };

  @override
  Future<ScenarioResult> simulate(List<WhatIf> events) async => parseObject(
    await _api.post('/scenarios/simulate', body: _body('What if', events)),
    ScenarioResult.fromJson,
  );

  @override
  Future<SavedScenario> save(String name, List<WhatIf> events) async =>
      parseObject(
        await _api.post('/scenarios', body: _body(name.trim(), events)),
        SavedScenario.fromJson,
      );

  @override
  Future<List<SavedScenario>> saved() async => parseData(
    await _api.get('/scenarios'),
    (d) => [
      for (final s in d! as List)
        SavedScenario.fromJson(s as Map<String, dynamic>),
    ],
  );

  @override
  Future<ScenarioResult> recalculate(String id) async => parseObject(
    await _api.post('/scenarios/$id/recalculate'),
    ScenarioResult.fromJson,
  );

  @override
  Future<void> delete(String id) async {
    await _api.delete('/scenarios/$id');
  }
}
