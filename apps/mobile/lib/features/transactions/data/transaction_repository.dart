import '../../../core/network/api_client.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/api_response.dart';
import '../domain/transaction.dart';
import '../domain/transaction_filter.dart';

/// Transactions API (spec §8). Writes take an idempotency key: reuse the
/// same key when retrying one submission, so it is never recorded twice.
abstract interface class TransactionRepository {
  /// Newest first, a page at a time.
  Future<Paged<Transaction>> list(
    TransactionFilter filter, {
    String? cursor,
    int? limit,
  });

  Future<Transaction> get(String id);

  Future<Transaction> create(NewTransaction input, {required String key});

  /// Returns the transfer's transaction id.
  Future<String> transfer({
    required String fromAccountId,
    required String toAccountId,
    required int amountMinor,
    required String currency,
    required DateTime date,
    String? description,
    required String key,
  });

  /// Cancels a posted transaction with a reversing entry.
  Future<void> reverse(String id, {String? reason});

  /// Reverses and records the corrected version in one step; returns it.
  Future<Transaction> correct(
    String id,
    NewTransaction replacement, {
    String? reason,
  });
}

class ApiTransactionRepository implements TransactionRepository {
  ApiTransactionRepository(this._api);

  final ApiClient _api;

  @override
  Future<Paged<Transaction>> list(
    TransactionFilter filter, {
    String? cursor,
    int? limit,
  }) async {
    final body = await _api.get(
      '/transactions',
      query: {
        'limit': limit,
        'cursor': cursor,
        'type': filter.type?.apiValue,
        'accountId': filter.accountId,
        'categoryId': filter.categoryId,
        'startDate': filter.startDate == null
            ? null
            : dateOnly(filter.startDate!),
        'endDate': filter.endDate == null ? null : dateOnly(filter.endDate!),
      },
    );
    return Paged.parse(body, Transaction.fromJson);
  }

  @override
  Future<Transaction> get(String id) async =>
      parseObject(await _api.get('/transactions/$id'), Transaction.fromJson);

  @override
  Future<Transaction> create(
    NewTransaction input, {
    required String key,
  }) async => parseObject(
    await _api.post('/transactions', body: bodyFor(input), idempotencyKey: key),
    Transaction.fromJson,
  );

  @override
  Future<String> transfer({
    required String fromAccountId,
    required String toAccountId,
    required int amountMinor,
    required String currency,
    required DateTime date,
    String? description,
    required String key,
  }) async {
    final body = await _api.post(
      '/transactions/transfers',
      body: {
        'sourceAccountId': fromAccountId,
        'destinationAccountId': toAccountId,
        'amount': amountMinor.toString(),
        'currency': currency,
        'description': ?_text(description),
        'transactionDate': date.toUtc().toIso8601String(),
      },
      idempotencyKey: key,
    );
    return parseObject(body, (j) => j['transactionId'] as String);
  }

  @override
  Future<void> reverse(String id, {String? reason}) async {
    await _api.post(
      '/transactions/$id/reverse',
      body: {'reason': ?_text(reason)},
    );
  }

  @override
  Future<Transaction> correct(
    String id,
    NewTransaction replacement, {
    String? reason,
  }) async {
    final body = await _api.post(
      '/transactions/$id/correct',
      body: {'reason': ?_text(reason), 'replacement': bodyFor(replacement)},
    );
    return parseObject(
      body,
      (j) => Transaction.fromJson(j['replacement'] as Map<String, dynamic>),
    );
  }

  /// The API body for [t]; also queued as-is for offline sync.
  static Map<String, Object?> bodyFor(NewTransaction t) => {
    'accountId': t.accountId,
    'type': t.type.apiValue,
    'amount': t.amountMinor.toString(),
    'currency': t.currency,
    'categoryId': ?t.categoryId,
    'description': ?_text(t.description),
    'transactionDate': t.date.toUtc().toIso8601String(),
  };

  static String? _text(String? s) {
    final t = s?.trim();
    return (t == null || t.isEmpty) ? null : t;
  }
}
