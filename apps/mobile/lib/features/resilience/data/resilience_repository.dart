import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/resilience.dart';

/// Task 12.4.8: GET /resilience works the indicators out now.
abstract interface class ResilienceRepository {
  Future<Resilience> current();
}

class ApiResilienceRepository implements ResilienceRepository {
  ApiResilienceRepository(this._api);

  final ApiClient _api;

  @override
  Future<Resilience> current() async =>
      parseObject(await _api.get('/resilience'), Resilience.fromJson);
}
