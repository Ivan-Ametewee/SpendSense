import 'dart:convert';

import '../../../core/database/app_database.dart';
import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/sync.dart';

/// Task 14.3.4: POST /sync/push.
abstract interface class SyncApi {
  Future<List<SyncResult>> push(String deviceId, List<SyncQueueData> ops);
}

class ApiSyncApi implements SyncApi {
  ApiSyncApi(this._api);

  final ApiClient _api;

  @override
  Future<List<SyncResult>> push(
    String deviceId,
    List<SyncQueueData> ops,
  ) async => parseObject(
    await _api.post(
      '/sync/push',
      body: {
        'deviceId': deviceId,
        'operations': [
          for (final o in ops)
            {
              'operationId': o.operationId,
              'type': o.type,
              'entityId': o.entityId,
              'payload': jsonDecode(o.payload),
            },
        ],
      },
    ),
    (d) => [
      for (final r in d['results'] as List)
        SyncResult.fromJson(r as Map<String, dynamic>),
    ],
  );
}
