import '../../../core/network/api_client.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/api_response.dart';
import '../domain/commitment.dart';

/// Task 11.5.2: commitments (spec §11) and their due occurrences (§12).
abstract interface class CommitmentRepository {
  Future<Paged<Commitment>> list({String? cursor, int? limit});

  Future<Commitment> create({
    required String name,
    required int amountMinor,
    required String currency,
    required Recurrence recurrence,
    required DateTime firstDueDate,
    required bool isMandatory,
  });

  /// Occurrences still to pay, soonest first.
  Future<Paged<BillDue>> listDue({String? cursor, int? limit});

  /// Task 11.5.8: records the payment as an expense from [accountId].
  Future<void> pay(
    String eventId, {
    required String accountId,
    int? amountMinor,
    DateTime? paidAt,
    String? categoryId,
    required String key,
  });
}

class ApiCommitmentRepository implements CommitmentRepository {
  ApiCommitmentRepository(this._api);

  final ApiClient _api;

  @override
  Future<Paged<Commitment>> list({String? cursor, int? limit}) async =>
      Paged.parse(
        await _api.get(
          '/commitments',
          query: {'cursor': cursor, 'limit': limit},
        ),
        Commitment.fromJson,
      );

  @override
  Future<Commitment> create({
    required String name,
    required int amountMinor,
    required String currency,
    required Recurrence recurrence,
    required DateTime firstDueDate,
    required bool isMandatory,
  }) async => parseObject(
    await _api.post(
      '/commitments',
      body: {
        'name': name.trim(),
        'amount': '$amountMinor',
        'currency': currency,
        'frequency': recurrence.apiValue,
        'nextDueDate': dateOnly(firstDueDate),
        'isMandatory': isMandatory,
      },
    ),
    Commitment.fromJson,
  );

  @override
  Future<Paged<BillDue>> listDue({String? cursor, int? limit}) async =>
      Paged.parse(
        await _api.get(
          '/scheduled-events',
          query: {'open': 'true', 'cursor': cursor, 'limit': limit},
        ),
        BillDue.fromJson,
      );

  @override
  Future<void> pay(
    String eventId, {
    required String accountId,
    int? amountMinor,
    DateTime? paidAt,
    String? categoryId,
    required String key,
  }) async {
    await _api.post(
      '/scheduled-events/$eventId/pay',
      body: {
        'accountId': accountId,
        'amount': ?amountMinor?.toString(),
        'paidAt': ?paidAt?.toUtc().toIso8601String(),
        'categoryId': ?categoryId,
      },
      idempotencyKey: key,
    );
  }
}
