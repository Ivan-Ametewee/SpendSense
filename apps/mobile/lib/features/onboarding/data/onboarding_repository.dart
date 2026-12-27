import '../../../core/errors/app_failure.dart';
import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/onboarding_draft.dart';

/// Onboarding against the API (Tasks 10.3.6-10.3.9).
abstract interface class OnboardingRepository {
  /// Done when the profile exists and has at least one account, so it
  /// survives reinstalls and resumes if setup was left half-way.
  Future<bool> isComplete();

  /// Creates the profile, saves preferences, then the first account with
  /// its opening balance. Safe to retry after a failure.
  Future<void> complete(OnboardingDraft draft);
}

class ApiOnboardingRepository implements OnboardingRepository {
  ApiOnboardingRepository(this._api);

  final ApiClient _api;

  @override
  Future<bool> isComplete() async {
    try {
      await _api.get('/users/me');
    } on AppFailure catch (f) {
      if (f.kind == FailureKind.notFound) return false;
      rethrow;
    }
    final body = await _api.get('/accounts');
    return parseData(body, (d) => (d! as List).isNotEmpty);
  }

  @override
  Future<void> complete(OnboardingDraft draft) async {
    // 10.3.6: the profile (with default preferences and ledger setup).
    try {
      await _api.post('/users/me', body: const <String, dynamic>{});
    } on AppFailure catch (f) {
      if (f.kind != FailureKind.conflict) rethrow; // already created
    }
    await _api.patch(
      '/preferences',
      body: {'defaultCurrency': draft.currency, 'timezone': draft.timezone},
    );
    // 10.3.7 + 10.3.8: the account; the API posts the opening balance
    // to the ledger in the same transaction.
    await _api.post(
      '/accounts',
      body: {
        'name': draft.accountName.trim(),
        'accountType': draft.accountType.apiValue,
        'currency': draft.currency,
        'openingBalance': draft.openingBalanceMinor.toString(),
      },
    );
  }
}
