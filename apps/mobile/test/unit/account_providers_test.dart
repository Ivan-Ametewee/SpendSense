import 'package:spendsense/core/database/database_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/accounts/data/account_repository.dart';
import 'package:spendsense/features/accounts/domain/account.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';
import 'package:spendsense/shared/enums/account_type.dart';
import 'package:spendsense/shared/models/money.dart';

import '../helpers/fake_auth_repository.dart';
import '../helpers/test_app.dart' show memoryDatabase;

class _Repo implements AccountRepository {
  int lists = 0;
  String owner = 'user-1';

  Account _a(String id, {String name = 'MoMo'}) => Account(
    id: id,
    name: name,
    type: AccountType.mobileMoney,
    openingBalance: const Money(0, 'GHS'),
    isActive: true,
  );

  @override
  Future<List<Account>> list({bool? active}) async {
    lists++;
    return [_a('$owner-account')];
  }

  @override
  Future<Account> get(String id) async => _a(id);

  @override
  Future<Account> create({
    required String name,
    required AccountType type,
    required String currency,
    required int openingBalanceMinor,
  }) async => _a('new', name: name);

  @override
  Future<Account> update(String id, {String? name, bool? isActive}) async =>
      _a(id, name: name ?? 'MoMo');
}

void main() {
  late FakeAuthRepository auth;
  late _Repo repo;
  late ProviderContainer c;

  setUp(() {
    auth = FakeAuthRepository(signedIn: true);
    repo = _Repo();
    c = ProviderContainer(
      overrides: [
        appDatabaseProvider.overrideWith(memoryDatabase),
        authRepositoryProvider.overrideWithValue(auth),
        accountRepositoryProvider.overrideWithValue(repo),
      ],
    );
    addTearDown(c.dispose);
  });

  test('creating an account refreshes the list', () async {
    final sub = c.listen(accountsProvider, (_, _) {});
    addTearDown(sub.close);
    await c.read(accountsProvider.future);
    await c
        .read(accountActionsProvider)
        .create(
          name: 'Wallet',
          type: AccountType.cash,
          currency: 'GHS',
          openingBalanceMinor: 0,
        );
    await c.read(accountsProvider.future);
    expect(repo.lists, 2);
  });

  test("another user never sees the previous user's accounts", () async {
    final sub = c.listen(accountsProvider, (_, _) {});
    addTearDown(sub.close);
    expect((await c.read(accountsProvider.future)).single.id, 'user-1-account');

    auth.setSignedIn(false);
    auth.currentUser = 'user-2';
    repo.owner = 'user-2';
    auth.setSignedIn(true);
    await Future<void>.delayed(Duration.zero);
    expect((await c.read(accountsProvider.future)).single.id, 'user-2-account');
  });
}
