import 'package:spendsense/core/database/app_database.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/sync/data/sync_api.dart';
import 'package:spendsense/features/sync/domain/sync.dart';

/// Answers every operation with [outcome] (or throws [failure]).
class FakeSyncApi implements SyncApi {
  SyncOutcome outcome = SyncOutcome.synced;
  String? message;
  AppFailure? failure;
  final pushed = <List<SyncQueueData>>[];
  final devices = <String>{};

  @override
  Future<List<SyncResult>> push(
    String deviceId,
    List<SyncQueueData> ops,
  ) async {
    pushed.add(ops);
    devices.add(deviceId);
    final f = failure;
    if (f != null) throw f;
    return [
      for (final o in ops) SyncResult(o.operationId, outcome, message: message),
    ];
  }
}
