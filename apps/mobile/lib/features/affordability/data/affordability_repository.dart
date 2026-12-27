import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/network_providers.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/api_response.dart';
import '../../../shared/models/money.dart';
import '../domain/affordability.dart';

/// Task 12.4.2: POST /affordability/assess. Nothing is recorded.
abstract interface class AffordabilityRepository {
  Future<AffordabilityAssessment> assess(
    Money amount, {
    DateTime? date,
    String? description,
  });
}

class ApiAffordabilityRepository implements AffordabilityRepository {
  ApiAffordabilityRepository(this._api);

  final ApiClient _api;

  @override
  Future<AffordabilityAssessment> assess(
    Money amount, {
    DateTime? date,
    String? description,
  }) async => parseObject(
    await _api.post(
      '/affordability/assess',
      body: {
        'purchaseAmount': '${amount.minor}',
        'currency': amount.currency,
        if (date != null) 'purchaseDate': dateOnly(date),
        'description': ?description,
      },
    ),
    AffordabilityAssessment.fromJson,
  );
}

final affordabilityRepositoryProvider = Provider<AffordabilityRepository>(
  (ref) => ApiAffordabilityRepository(ref.watch(apiClientProvider)),
);
