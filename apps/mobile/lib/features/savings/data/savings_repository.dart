import '../../../core/network/api_client.dart';
import '../../../core/utils/ids.dart';
import '../../../shared/models/api_response.dart';
import '../domain/savings_goal.dart';

/// Savings goals API (spec §13).
abstract interface class SavingsRepository {
  /// Active goals.
  Future<List<SavingsGoal>> list();

  Future<SavingsGoal> create({
    required String name,
    required int targetMinor,
    required String currency,
    DateTime? targetDate,
  });

  /// Moves money from [fromAccountId] into the savings account
  /// [toAccountId] and counts it towards the goal.
  Future<void> contribute(
    String goalId, {
    required int amountMinor,
    required String currency,
    required String fromAccountId,
    required String toAccountId,
    DateTime? at,
    required String key,
  });
}

class ApiSavingsRepository implements SavingsRepository {
  ApiSavingsRepository(this._api);

  final ApiClient _api;

  @override
  Future<List<SavingsGoal>> list() async => parseData(
    await _api.get('/savings-goals'),
    (d) => [
      for (final g in d! as List)
        SavingsGoal.fromJson(g as Map<String, dynamic>),
    ],
  );

  @override
  Future<SavingsGoal> create({
    required String name,
    required int targetMinor,
    required String currency,
    DateTime? targetDate,
  }) async => parseObject(
    await _api.post(
      '/savings-goals',
      body: {
        'name': name.trim(),
        'targetAmount': '$targetMinor',
        'currency': currency,
        'targetDate': ?(targetDate == null ? null : dateOnly(targetDate)),
      },
    ),
    SavingsGoal.fromJson,
  );

  @override
  Future<void> contribute(
    String goalId, {
    required int amountMinor,
    required String currency,
    required String fromAccountId,
    required String toAccountId,
    DateTime? at,
    required String key,
  }) async {
    await _api.post(
      '/savings-goals/$goalId/contributions',
      body: {
        'amount': '$amountMinor',
        'currency': currency,
        'sourceAccountId': fromAccountId,
        'destinationAccountId': toAccountId,
        'contributedAt': ?at?.toUtc().toIso8601String(),
      },
      idempotencyKey: key,
    );
  }
}
