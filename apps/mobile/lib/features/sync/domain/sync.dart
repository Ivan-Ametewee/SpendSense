import '../../../core/errors/app_failure.dart';
import '../../../shared/models/money.dart';
import '../../transactions/domain/transaction.dart';

/// Where a queued change stands (Task 14.2.3).
enum SyncState {
  /// Waiting to be sent, or to be sent again.
  pending('PENDING'),

  /// The server's records changed; the user decides (14.3.10).
  conflict('CONFLICT'),

  /// The server can't accept it as it is.
  failed('FAILED');

  const SyncState(this.apiValue);

  final String apiValue;

  static SyncState parse(String v) =>
      values.firstWhere((s) => s.apiValue == v, orElse: () => pending);

  bool get needsUser => this != pending;
}

/// An entry recorded on this phone, not yet accepted by the server.
class PendingEntry {
  const PendingEntry({
    required this.id,
    required this.operationId,
    required this.type,
    required this.amount,
    required this.accountId,
    required this.date,
    required this.state,
    this.description,
    this.error,
  });

  final String id;
  final String operationId;
  final TransactionType type;
  final Money amount;
  final String accountId;
  final DateTime date;
  final String? description;
  final SyncState state;

  /// The server's explanation for a conflict or failure.
  final String? error;
}

/// Task 14.3.6: the server's verdict on one operation (spec §22.1).
enum SyncOutcome { synced, conflict, failed, retry }

class SyncResult {
  const SyncResult(this.operationId, this.outcome, {this.message});

  factory SyncResult.fromJson(Map<String, dynamic> json) => SyncResult(
    json['operationId'] as String?,
    switch (json['status']) {
      'SYNCED' => SyncOutcome.synced,
      'CONFLICT' => SyncOutcome.conflict,
      'FAILED' => SyncOutcome.failed,
      _ => SyncOutcome.retry,
    },
    message: (json['error'] as Map?)?['message'] as String?,
  );

  final String? operationId;
  final SyncOutcome outcome;
  final String? message;
}

/// No connection, or no answer: worth saving locally and trying later.
bool isOffline(Object error) =>
    error is AppFailure &&
    (error.kind == FailureKind.network || error.kind == FailureKind.timeout);
