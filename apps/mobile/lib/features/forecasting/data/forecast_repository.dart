import '../../../core/errors/app_failure.dart';
import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/forecast.dart';

/// Task 12.2.2: cash-flow forecasts (spec §16).
abstract interface class ForecastRepository {
  /// The latest stored forecast for [horizonDays], or null if none yet.
  Future<Forecast?> latest({int horizonDays});

  /// 12.2.8: calculates a new one from today's records.
  Future<Forecast> generate({int horizonDays});

  /// 12.2.9: earlier forecasts, newest first (no points).
  Future<List<Forecast>> history({int limit});

  Future<Allowance> allowance();
}

class ApiForecastRepository implements ForecastRepository {
  ApiForecastRepository(this._api);

  final ApiClient _api;

  @override
  Future<Forecast?> latest({int horizonDays = 30}) async {
    try {
      return parseObject(
        await _api.get(
          '/cash-flow/forecast/latest',
          query: {'horizonDays': horizonDays},
        ),
        Forecast.fromJson,
      );
    } on AppFailure catch (f) {
      if (f.kind == FailureKind.notFound) return null;
      rethrow;
    }
  }

  @override
  Future<Forecast> generate({int horizonDays = 30}) async => parseObject(
    await _api.post(
      '/cash-flow/forecast',
      body: {'horizonDays': horizonDays, 'granularity': 'DAILY'},
    ),
    Forecast.fromJson,
  );

  @override
  Future<List<Forecast>> history({int limit = 10}) async => parseData(
    await _api.get('/cash-flow/forecast/history', query: {'limit': limit}),
    (d) => [
      for (final f in d! as List) Forecast.fromJson(f as Map<String, dynamic>),
    ],
  );

  @override
  Future<Allowance> allowance() async => parseObject(
    await _api.get('/cash-flow/allowance', query: {'period': 'DAILY'}),
    Allowance.fromJson,
  );
}
