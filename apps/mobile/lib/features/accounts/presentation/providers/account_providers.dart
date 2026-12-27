import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../../shared/enums/account_type.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../../dashboard/presentation/providers/dashboard_providers.dart';
import '../../../sync/presentation/providers/sync_providers.dart';
import '../../data/account_repository.dart';
import '../../domain/account.dart';

final accountRepositoryProvider = Provider<AccountRepository>(
  (ref) => ApiAccountRepository(ref.watch(apiClientProvider)),
);

/// All the user's accounts, active and archived (oldest first).
/// Offline, the copy from the last fetch (Task 14.1.5).
final accountsProvider = FutureProvider.autoDispose<List<Account>>((ref) {
  ref.watch(currentUserIdProvider);
  final store = ref.watch(offlineStoreProvider);
  return withOfflineCopy(
    fetch: ref.watch(accountRepositoryProvider).list,
    save: store.cacheAccounts,
    saved: store.cachedAccounts,
  );
});

/// One account with its server-calculated balance.
final accountProvider = FutureProvider.autoDispose.family<Account, String>((
  ref,
  id,
) {
  ref.watch(currentUserIdProvider);
  return ref.watch(accountRepositoryProvider).get(id);
});

/// Account changes; refreshes the cached lists afterwards.
class AccountActions {
  AccountActions(this._ref);

  final Ref _ref;

  AccountRepository get _repo => _ref.read(accountRepositoryProvider);

  Future<Account> create({
    required String name,
    required AccountType type,
    required String currency,
    required int openingBalanceMinor,
  }) async {
    final account = await _repo.create(
      name: name,
      type: type,
      currency: currency,
      openingBalanceMinor: openingBalanceMinor,
    );
    _ref
      ..invalidate(accountsProvider)
      ..invalidate(overviewProvider);
    return account;
  }

  Future<Account> update(String id, {String? name, bool? isActive}) async {
    final account = await _repo.update(id, name: name, isActive: isActive);
    _ref
      ..invalidate(accountsProvider)
      ..invalidate(overviewProvider)
      ..invalidate(accountProvider(id));
    return account;
  }
}

final accountActionsProvider = Provider<AccountActions>(AccountActions.new);
