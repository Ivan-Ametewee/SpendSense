import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/accounts/data/account_repository.dart';
import 'package:spendsense/shared/enums/account_type.dart';

import '../helpers/fake_api.dart';

Map<String, Object?> _account({String id = 'a1', String? balance = '50000'}) =>
    {
      'id': id,
      'name': 'MoMo',
      'accountType': 'MOBILE_MONEY',
      'currency': 'GHS',
      'openingBalance': '50000',
      'isActive': true,
      'balance': ?balance,
    };

void main() {
  test('lists, optionally only active accounts', () async {
    final (api, http) = fakeApi(
      (_) => (200, ok([_account(), _account(id: 'a2')])),
    );
    final repo = ApiAccountRepository(api);
    expect((await repo.list()).map((a) => a.id), ['a1', 'a2']);
    await repo.list(active: true);
    expect(http.requests.map(route), [
      'GET /accounts',
      'GET /accounts?active=true',
    ]);
  });

  test('gets one account with its balance', () async {
    final (api, http) = fakeApi((_) => (200, ok(_account(balance: '120'))));
    final a = await ApiAccountRepository(api).get('a1');
    expect(a.balance?.minor, 120);
    expect(route(http.requests.single), 'GET /accounts/a1');
  });

  test('creates with the opening balance in minor units', () async {
    final (api, http) = fakeApi((_) => (201, ok(_account(balance: null))));
    await ApiAccountRepository(api).create(
      name: ' Wallet ',
      type: AccountType.cash,
      currency: 'GHS',
      openingBalanceMinor: 2500,
    );
    expect(route(http.requests.single), 'POST /accounts');
    expect(sentBody(http.requests.single), {
      'name': 'Wallet',
      'accountType': 'CASH',
      'currency': 'GHS',
      'openingBalance': '2500',
    });
  });

  test('updates only the given fields', () async {
    final (api, http) = fakeApi((_) => (200, ok(_account(balance: null))));
    final repo = ApiAccountRepository(api);
    await repo.update('a1', name: ' New name ');
    await repo.update('a1', isActive: false);
    expect(http.requests.map(route), [
      'PATCH /accounts/a1',
      'PATCH /accounts/a1',
    ]);
    expect(sentBody(http.requests[0]), {'name': 'New name'});
    expect(sentBody(http.requests[1]), {'isActive': false});
  });
}
