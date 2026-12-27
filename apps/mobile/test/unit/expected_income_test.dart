import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/income/data/expected_income_repository.dart';
import 'package:spendsense/features/income/domain/expected_income.dart';

import '../helpers/fake_api.dart';

Map<String, Object?> _income({String status = 'EXPECTED', String? received}) =>
    {
      'id': 'e1',
      'incomeSourceId': null,
      'amount': '300000',
      'currency': 'GHS',
      'expectedDate': '2026-12-31',
      'confidence': 'HIGH',
      'status': status,
      'notes': 'Salary',
      'receivedAt': null,
      'receivedAmount': received,
      'receivedTransactionId': null,
      'createdAt': '2026-12-01T00:00:00.000Z',
    };

void main() {
  test('reads expected income', () {
    final e = ExpectedIncome.fromJson(_income());
    expect(e.amount.minor, 300000);
    expect(e.expectedDate, DateTime(2026, 12, 31));
    expect(e.confidence, IncomeConfidence.high);
    expect(e.title, 'Salary');
    expect(e.isLate(DateTime(2026, 12, 31, 20)), isFalse);
    expect(e.isLate(DateTime(2027, 1, 1)), isTrue);
    final r = ExpectedIncome.fromJson(
      _income(status: 'RECEIVED', received: '250000'),
    );
    expect(r.status.isOpen, isFalse);
    expect(r.receivedAmount?.minor, 250000);
    expect(r.isLate(DateTime(2027, 2, 1)), isFalse);
  });

  test('lists open income, creates, receives and cancels', () async {
    final (api, http) = fakeApi((r) {
      if (r.method == 'GET') {
        return (
          200,
          {
            'success': true,
            'data': [_income()],
            'pagination': {'limit': 20, 'hasMore': false, 'nextCursor': null},
          },
        );
      }
      return (200, ok(_income()));
    });
    final repo = ApiExpectedIncomeRepository(api);
    expect((await repo.listOpen()).items.single.id, 'e1');
    await repo.create(
      amountMinor: 300000,
      currency: 'GHS',
      expectedDate: DateTime(2026, 12, 31),
      confidence: IncomeConfidence.high,
      notes: '  ',
    );
    expect(sentBody(http.requests.last), {
      'amount': '300000',
      'currency': 'GHS',
      'expectedDate': '2026-12-31',
      'confidence': 'HIGH',
    });
    await repo.receive('e1', accountId: 'a1', receivedMinor: 250000, key: 'k1');
    expect(sentBody(http.requests.last), {
      'accountId': 'a1',
      'receivedAmount': '250000',
    });
    expect(http.sentHeaders.last['Idempotency-Key'], 'k1');
    await repo.cancel('e1');
    expect(http.requests.map(route), [
      'GET /expected-income?open=true',
      'POST /expected-income',
      'POST /expected-income/e1/receive',
      'POST /expected-income/e1/cancel',
    ]);
  });
}
