import '../../../core/network/api_client.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/api_response.dart';
import '../domain/debt.dart';

/// Debts API (spec §14).
abstract interface class DebtRepository {
  Future<List<Debt>> list();

  /// [accountId]: where a loan was paid into, or lent money came from,
  /// now. Null for a debt that already existed.
  Future<Debt> create({
    required String name,
    required DebtKind kind,
    required int principalMinor,
    required String currency,
    DateTime? dueDate,
    String? accountId,
  });

  /// Task 11.6.8: a repayment, from (owed) or into (lent) [accountId].
  Future<void> pay(
    String debtId, {
    required int amountMinor,
    required String currency,
    required String accountId,
    DateTime? at,
    required String key,
  });
}

class ApiDebtRepository implements DebtRepository {
  ApiDebtRepository(this._api);

  final ApiClient _api;

  @override
  Future<List<Debt>> list() async => parseData(
    await _api.get('/debts'),
    (d) => [
      for (final x in d! as List) Debt.fromJson(x as Map<String, dynamic>),
    ],
  );

  @override
  Future<Debt> create({
    required String name,
    required DebtKind kind,
    required int principalMinor,
    required String currency,
    DateTime? dueDate,
    String? accountId,
  }) async => parseObject(
    await _api.post(
      '/debts',
      body: {
        'name': name.trim(),
        'type': kind.apiValue,
        'principalAmount': '$principalMinor',
        'currency': currency,
        'dueDate': ?(dueDate == null ? null : dateOnly(dueDate)),
        'accountId': ?accountId,
      },
    ),
    Debt.fromJson,
  );

  @override
  Future<void> pay(
    String debtId, {
    required int amountMinor,
    required String currency,
    required String accountId,
    DateTime? at,
    required String key,
  }) async {
    await _api.post(
      '/debts/$debtId/payments',
      body: {
        'amount': '$amountMinor',
        'currency': currency,
        'accountId': accountId,
        'paymentDate': ?at?.toUtc().toIso8601String(),
      },
      idempotencyKey: key,
    );
  }
}
