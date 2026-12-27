import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/commitments/data/commitment_repository.dart';
import 'package:spendsense/features/commitments/domain/commitment.dart';

import '../helpers/fake_api.dart';

final _commitment = {
  'id': 'c1',
  'name': 'Rent',
  'description': null,
  'amount': '120000',
  'currency': 'GHS',
  'frequency': 'MONTHLY',
  'priority': 'MEDIUM',
  'status': 'ACTIVE',
  'isMandatory': true,
  'nextDueDate': '2027-01-01',
  'createdAt': '2026-12-01T00:00:00.000Z',
};

final _event = {
  'id': 's1',
  'type': 'EXPENSE',
  'commitmentId': 'c1',
  'expectedIncomeId': null,
  'name': 'Rent',
  'amount': '120000',
  'currency': 'GHS',
  'dueDate': '2027-01-01',
  'status': 'EXPECTED',
  'actualTransactionId': null,
  'createdAt': '2026-12-01T00:00:00.000Z',
};

Map<String, Object?> _page(Object item) => {
  'success': true,
  'data': [item],
  'pagination': {'limit': 20, 'hasMore': false, 'nextCursor': null},
};

void main() {
  test('reads commitments and due bills', () {
    final c = Commitment.fromJson(_commitment);
    expect(c.recurrence, Recurrence.monthly);
    expect(c.recurrence.label, 'Monthly');
    expect(c.amount.minor, 120000);
    final b = BillDue.fromJson(_event);
    expect(b.isExpense, isTrue);
    expect(b.isOverdue(DateTime(2027, 1, 1, 22)), isFalse);
    expect(b.isOverdue(DateTime(2027, 1, 2)), isTrue);
  });

  test('lists, creates and pays', () async {
    final (api, http) = fakeApi((r) {
      if (r.method == 'GET') {
        return (
          200,
          _page(r.uri.path.endsWith('commitments') ? _commitment : _event),
        );
      }
      return (201, ok(_commitment));
    });
    final repo = ApiCommitmentRepository(api);
    expect((await repo.list()).items.single.name, 'Rent');
    expect((await repo.listDue()).items.single.id, 's1');
    await repo.create(
      name: ' Rent ',
      amountMinor: 120000,
      currency: 'GHS',
      recurrence: Recurrence.monthly,
      firstDueDate: DateTime(2027, 1, 1),
      isMandatory: true,
    );
    expect(sentBody(http.requests.last), {
      'name': 'Rent',
      'amount': '120000',
      'currency': 'GHS',
      'frequency': 'MONTHLY',
      'nextDueDate': '2027-01-01',
      'isMandatory': true,
    });
    await repo.pay('s1', accountId: 'a1', key: 'k');
    expect(sentBody(http.requests.last), {'accountId': 'a1'});
    expect(http.sentHeaders.last['Idempotency-Key'], 'k');
    expect(http.requests.map(route), [
      'GET /commitments',
      'GET /scheduled-events?open=true',
      'POST /commitments',
      'POST /scheduled-events/s1/pay',
    ]);
  });
}
