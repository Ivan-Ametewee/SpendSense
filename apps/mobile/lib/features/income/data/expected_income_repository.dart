import '../../../core/network/api_client.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/api_response.dart';
import '../domain/expected_income.dart';

/// Task 11.4.2: expected income API (spec §10).
abstract interface class ExpectedIncomeRepository {
  /// Income still to come, soonest first.
  Future<Paged<ExpectedIncome>> listOpen({String? cursor, int? limit});

  Future<ExpectedIncome> create({
    required int amountMinor,
    required String currency,
    required DateTime expectedDate,
    required IncomeConfidence confidence,
    String? notes,
  });

  /// Confirms receipt into [accountId]; records the income transaction.
  /// [receivedMinor] when a different amount arrived.
  Future<void> receive(
    String id, {
    required String accountId,
    int? receivedMinor,
    DateTime? receivedAt,
    String? categoryId,
    required String key,
  });

  Future<void> cancel(String id);
}

class ApiExpectedIncomeRepository implements ExpectedIncomeRepository {
  ApiExpectedIncomeRepository(this._api);

  final ApiClient _api;

  @override
  Future<Paged<ExpectedIncome>> listOpen({String? cursor, int? limit}) async =>
      Paged.parse(
        await _api.get(
          '/expected-income',
          query: {'open': 'true', 'cursor': cursor, 'limit': limit},
        ),
        ExpectedIncome.fromJson,
      );

  @override
  Future<ExpectedIncome> create({
    required int amountMinor,
    required String currency,
    required DateTime expectedDate,
    required IncomeConfidence confidence,
    String? notes,
  }) async {
    final n = notes?.trim();
    return parseObject(
      await _api.post(
        '/expected-income',
        body: {
          'amount': '$amountMinor',
          'currency': currency,
          'expectedDate': dateOnly(expectedDate),
          'confidence': confidence.apiValue,
          'notes': ?(n == null || n.isEmpty ? null : n),
        },
      ),
      ExpectedIncome.fromJson,
    );
  }

  @override
  Future<void> receive(
    String id, {
    required String accountId,
    int? receivedMinor,
    DateTime? receivedAt,
    String? categoryId,
    required String key,
  }) async {
    await _api.post(
      '/expected-income/$id/receive',
      body: {
        'accountId': accountId,
        'receivedAmount': ?receivedMinor?.toString(),
        'receivedDate': ?receivedAt?.toUtc().toIso8601String(),
        'categoryId': ?categoryId,
      },
      idempotencyKey: key,
    );
  }

  @override
  Future<void> cancel(String id) async {
    await _api.post('/expected-income/$id/cancel');
  }
}
