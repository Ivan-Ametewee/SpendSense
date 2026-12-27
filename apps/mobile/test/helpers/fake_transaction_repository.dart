import 'dart:async';

import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/transactions/data/transaction_repository.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/features/transactions/domain/transaction_filter.dart';
import 'package:spendsense/shared/models/api_response.dart';
import 'package:spendsense/shared/models/money.dart';

Transaction testTransaction({
  String id = 't1',
  TransactionType type = TransactionType.expense,
  int amount = 1500,
  String accountId = 'a1',
  String? destinationAccountId,
  String? categoryId,
  String? description = 'Trotro',
  DateTime? date,
  TransactionStatus status = TransactionStatus.posted,
  String? reversalOfId,
  String? reversedById,
}) => Transaction(
  id: id,
  accountId: accountId,
  destinationAccountId: destinationAccountId,
  categoryId: categoryId,
  type: type,
  status: status,
  amount: Money(amount, 'GHS'),
  description: description,
  transactionDate: date ?? DateTime.now(),
  reversalOfId: reversalOfId,
  reversedById: reversedById,
);

/// In-memory transactions served [pageSize] at a time, newest first as
/// given. Records calls; [failure] fails the next call.
class FakeTransactionRepository implements TransactionRepository {
  FakeTransactionRepository([List<Transaction>? items, this.pageSize = 20])
    : items = items ?? [testTransaction()];

  final List<Transaction> items;
  final int pageSize;
  AppFailure? failure;

  /// While set, list reads wait for it (loading-state tests).
  Completer<void>? hold;
  final calls = <String>[];

  /// [calls] without the list reads.
  List<String> get writes => calls.where((c) => !c.startsWith('list')).toList();
  final filters = <TransactionFilter>[];

  void _fail() {
    final f = failure;
    if (f != null) {
      failure = null;
      throw f;
    }
  }

  @override
  Future<Paged<Transaction>> list(
    TransactionFilter filter, {
    String? cursor,
    int? limit,
  }) async {
    calls.add('list ${cursor ?? '-'}');
    filters.add(filter);
    await hold?.future;
    _fail();
    final matching = items
        .where((t) => filter.type == null || t.type == filter.type)
        .where(
          (t) => filter.accountId == null || t.accountId == filter.accountId,
        )
        .toList();
    final start = cursor == null ? 0 : int.parse(cursor);
    final end = (start + pageSize).clamp(0, matching.length);
    return Paged(
      items: matching.sublist(start, end),
      pagination: Pagination(
        limit: pageSize,
        hasMore: end < matching.length,
        nextCursor: end < matching.length ? '$end' : null,
      ),
    );
  }

  @override
  Future<Transaction> get(String id) async {
    _fail();
    return items.firstWhere(
      (t) => t.id == id,
      orElse: () => throw const AppFailure(FailureKind.notFound),
    );
  }

  @override
  Future<Transaction> create(
    NewTransaction input, {
    required String key,
  }) async {
    calls.add(
      'create ${input.type.apiValue} ${input.amountMinor} ${input.accountId} '
      '${input.categoryId ?? '-'} key=$key',
    );
    _fail();
    final t = testTransaction(
      id: 't${items.length + 1}',
      type: input.type,
      amount: input.amountMinor,
      accountId: input.accountId,
      categoryId: input.categoryId,
      description: input.description,
      date: input.date,
    );
    items.insert(0, t);
    return t;
  }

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
    calls.add('transfer $amountMinor $fromAccountId->$toAccountId key=$key');
    _fail();
    final t = testTransaction(
      id: 't${items.length + 1}',
      type: TransactionType.transfer,
      amount: amountMinor,
      accountId: fromAccountId,
      destinationAccountId: toAccountId,
      description: description,
      date: date,
    );
    items.insert(0, t);
    return t.id;
  }

  @override
  Future<void> reverse(String id, {String? reason}) async {
    calls.add('reverse $id ${reason ?? '-'}');
    _fail();
    _reverse(id, reason);
  }

  @override
  Future<Transaction> correct(
    String id,
    NewTransaction replacement, {
    String? reason,
  }) async {
    calls.add('correct $id ${replacement.amountMinor} ${reason ?? '-'}');
    _fail();
    _reverse(id, reason);
    return create(replacement, key: 'correction');
  }

  void _reverse(String id, String? reason) {
    final i = items.indexWhere((t) => t.id == id);
    final o = items[i];
    final reversalId = 'r$id';
    items[i] = testTransaction(
      id: o.id,
      type: o.type,
      amount: o.amount.minor,
      accountId: o.accountId,
      description: o.description,
      date: o.transactionDate,
      status: TransactionStatus.reversed,
      reversedById: reversalId,
    );
    items.insert(
      0,
      testTransaction(
        id: reversalId,
        type: o.type,
        amount: o.amount.minor,
        accountId: o.accountId,
        description: 'Reversal${reason == null ? '' : ': $reason'}',
        reversalOfId: o.id,
      ),
    );
  }
}
