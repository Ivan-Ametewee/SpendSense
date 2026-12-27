import 'dart:async';

import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/data/account_repository.dart';
import 'package:spendsense/features/accounts/domain/account.dart';
import 'package:spendsense/shared/enums/account_type.dart';
import 'package:spendsense/shared/models/money.dart';

Account testAccount({
  String id = 'a1',
  String name = 'MTN MoMo',
  AccountType type = AccountType.mobileMoney,
  int balance = 125050,
  bool isActive = true,
}) => Account(
  id: id,
  name: name,
  type: type,
  openingBalance: const Money(0, 'GHS'),
  isActive: isActive,
  balance: Money(balance, 'GHS'),
);

/// In-memory accounts; [failure] makes every call fail, [hold] keeps
/// list() pending (loading state).
class FakeAccountRepository implements AccountRepository {
  FakeAccountRepository([List<Account>? accounts])
    : accounts = accounts ?? [testAccount()];

  final List<Account> accounts;
  AppFailure? failure;
  Completer<void>? hold;
  final calls = <String>[];

  Future<void> _gate() async {
    if (hold != null) await hold!.future;
    if (failure != null) throw failure!;
  }

  @override
  Future<List<Account>> list({bool? active}) async {
    await _gate();
    return List.of(accounts);
  }

  @override
  Future<Account> get(String id) async {
    await _gate();
    return accounts.firstWhere(
      (a) => a.id == id,
      orElse: () => throw const AppFailure(FailureKind.notFound),
    );
  }

  @override
  Future<Account> create({
    required String name,
    required AccountType type,
    required String currency,
    required int openingBalanceMinor,
  }) async {
    calls.add('create $name ${type.apiValue} $openingBalanceMinor');
    await _gate();
    final a = Account(
      id: 'a${accounts.length + 1}',
      name: name.trim(),
      type: type,
      openingBalance: Money(openingBalanceMinor, currency),
      isActive: true,
      balance: Money(openingBalanceMinor, currency),
    );
    accounts.add(a);
    return a;
  }

  @override
  Future<Account> update(String id, {String? name, bool? isActive}) async {
    calls.add('update $id ${name ?? '-'} ${isActive ?? '-'}');
    await _gate();
    final i = accounts.indexWhere((a) => a.id == id);
    final old = accounts[i];
    final a = Account(
      id: id,
      name: name?.trim() ?? old.name,
      type: old.type,
      openingBalance: old.openingBalance,
      isActive: isActive ?? old.isActive,
      balance: old.balance,
    );
    accounts[i] = a;
    return a;
  }
}
