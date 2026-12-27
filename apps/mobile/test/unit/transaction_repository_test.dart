import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/utils/ids.dart';
import 'package:spendsense/features/transactions/data/transaction_repository.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/features/transactions/domain/transaction_filter.dart';

import '../helpers/fake_api.dart';

Map<String, Object?> _tx(String id) => {
  'id': id,
  'accountId': 'a1',
  'destinationAccountId': null,
  'categoryId': null,
  'type': 'EXPENSE',
  'status': 'POSTED',
  'amount': '1500',
  'currency': 'GHS',
  'description': null,
  'transactionDate': '2026-12-19T10:30:00.000Z',
  'reversedByTransactionId': null,
  'reversalOfTransactionId': null,
};

final _expense = NewTransaction(
  type: TransactionType.expense,
  accountId: 'a1',
  amountMinor: 1500,
  currency: 'GHS',
  date: DateTime.utc(2026, 12, 19, 10, 30),
  categoryId: 'c1',
  description: '  Trotro  ',
);

void main() {
  test('lists with filters and cursor', () async {
    final (api, http) = fakeApi(
      (_) => (
        200,
        {
          ...ok([_tx('t1')]),
          'pagination': {'limit': 20, 'hasMore': true, 'nextCursor': 'next'},
        },
      ),
    );
    final page = await ApiTransactionRepository(api).list(
      TransactionFilter(
        type: TransactionType.expense,
        accountId: 'a1',
        startDate: DateTime(2026, 12, 1),
        endDate: DateTime(2026, 12, 31),
      ),
      cursor: 'c0',
      limit: 20,
    );
    expect(page.items.single.id, 't1');
    expect(page.pagination.nextCursor, 'next');
    expect(
      route(http.requests.single),
      'GET /transactions?limit=20&cursor=c0&type=EXPENSE&accountId=a1'
      '&startDate=2026-12-01&endDate=2026-12-31',
    );
  });

  test('creates with an idempotency key and a trimmed description', () async {
    final (api, http) = fakeApi((_) => (201, ok(_tx('t1'))));
    await ApiTransactionRepository(api).create(_expense, key: 'k-1');
    final r = http.requests.single;
    expect(route(r), 'POST /transactions');
    expect(r.headers['Idempotency-Key'], 'k-1');
    expect(sentBody(r), {
      'accountId': 'a1',
      'type': 'EXPENSE',
      'amount': '1500',
      'currency': 'GHS',
      'categoryId': 'c1',
      'description': 'Trotro',
      'transactionDate': '2026-12-19T10:30:00.000Z',
    });
  });

  test('transfers', () async {
    final (api, http) = fakeApi(
      (_) => (201, ok({'transactionId': 't9', 'transferGroupId': 'g'})),
    );
    final id = await ApiTransactionRepository(api).transfer(
      fromAccountId: 'a1',
      toAccountId: 'a2',
      amountMinor: 5000,
      currency: 'GHS',
      date: DateTime.utc(2026, 12, 19),
      description: ' ',
      key: 'k-2',
    );
    expect(id, 't9');
    expect(route(http.requests.single), 'POST /transactions/transfers');
    expect(http.requests.single.headers['Idempotency-Key'], 'k-2');
    expect(sentBody(http.requests.single), {
      'sourceAccountId': 'a1',
      'destinationAccountId': 'a2',
      'amount': '5000',
      'currency': 'GHS',
      'transactionDate': '2026-12-19T00:00:00.000Z',
    });
  });

  test('reverses and corrects', () async {
    final (api, http) = fakeApi(
      (r) => (
        201,
        ok(
          r.path.endsWith('/correct')
              ? {'originalTransactionId': 't1', 'replacement': _tx('t3')}
              : {'originalTransactionId': 't1'},
        ),
      ),
    );
    final repo = ApiTransactionRepository(api);
    await repo.reverse('t1', reason: 'Recorded twice');
    final fixed = await repo.correct('t1', _expense, reason: 'Wrong amount');
    expect(fixed.id, 't3');
    expect(http.requests.map(route), [
      'POST /transactions/t1/reverse',
      'POST /transactions/t1/correct',
    ]);
    expect(sentBody(http.requests[0]), {'reason': 'Recorded twice'});
    expect((sentBody(http.requests[1])! as Map)['reason'], 'Wrong amount');
  });

  test('ids and dates', () {
    final a = newUuid();
    expect(
      a,
      matches(
        RegExp(
          r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
        ),
      ),
    );
    expect(newUuid(), isNot(a));
    expect(dateOnly(DateTime(2026, 1, 5)), '2026-01-05');
  });
}
