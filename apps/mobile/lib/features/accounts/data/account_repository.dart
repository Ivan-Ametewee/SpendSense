import '../../../core/network/api_client.dart';
import '../../../shared/enums/account_type.dart';
import '../../../shared/models/api_response.dart';
import '../domain/account.dart';

/// Accounts API (spec §6).
abstract interface class AccountRepository {
  /// All accounts, oldest first; [active] filters archived ones.
  Future<List<Account>> list({bool? active});

  Future<Account> get(String id);

  /// The opening balance is posted to the ledger by the API.
  Future<Account> create({
    required String name,
    required AccountType type,
    required String currency,
    required int openingBalanceMinor,
  });

  /// Type and currency are fixed after creation; only these can change.
  Future<Account> update(String id, {String? name, bool? isActive});
}

class ApiAccountRepository implements AccountRepository {
  ApiAccountRepository(this._api);

  final ApiClient _api;

  @override
  Future<List<Account>> list({bool? active}) async {
    final body = await _api.get('/accounts', query: {'active': active});
    return parseData(
      body,
      (d) => [
        for (final a in d! as List) Account.fromJson(a as Map<String, dynamic>),
      ],
    );
  }

  @override
  Future<Account> get(String id) async =>
      parseObject(await _api.get('/accounts/$id'), Account.fromJson);

  @override
  Future<Account> create({
    required String name,
    required AccountType type,
    required String currency,
    required int openingBalanceMinor,
  }) async => parseObject(
    await _api.post(
      '/accounts',
      body: {
        'name': name.trim(),
        'accountType': type.apiValue,
        'currency': currency,
        'openingBalance': openingBalanceMinor.toString(),
      },
    ),
    Account.fromJson,
  );

  @override
  Future<Account> update(String id, {String? name, bool? isActive}) async =>
      parseObject(
        await _api.patch(
          '/accounts/$id',
          body: {'name': ?name?.trim(), 'isActive': ?isActive},
        ),
        Account.fromJson,
      );
}
