import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/transactions/domain/transaction.dart';
import 'package:spendsense/shared/models/money.dart';

Map<String, Object?> _json({
  String type = 'EXPENSE',
  String status = 'POSTED',
  String? reversalOf,
  String? reversedBy,
}) => {
  'id': 't1',
  'accountId': 'a1',
  'destinationAccountId': null,
  'categoryId': 'c1',
  'type': type,
  'status': status,
  'source': 'MANUAL',
  'amount': '15000',
  'currency': 'GHS',
  'description': 'Transport',
  'transferGroupId': null,
  'transactionDate': '2026-12-19T10:30:00.000Z',
  'createdAt': '2026-12-19T10:31:00.000Z',
  'reversedByTransactionId': reversedBy,
  'reversalOfTransactionId': reversalOf,
};

void main() {
  test('reads the API transaction view', () {
    final t = Transaction.fromJson(_json());
    expect(t.type, TransactionType.expense);
    expect(t.amount, const Money(15000, 'GHS'));
    expect(t.transactionDate, DateTime.utc(2026, 12, 19, 10, 30));
    expect(t.flow, MoneyFlow.moneyOut);
    expect(t.isReversal, isFalse);
  });

  test('a reversal flips the direction', () {
    expect(
      Transaction.fromJson(_json(reversalOf: 't0')).flow,
      MoneyFlow.moneyIn,
    );
    expect(
      Transaction.fromJson(_json(type: 'INCOME', reversalOf: 't0')).flow,
      MoneyFlow.moneyOut,
    );
  });

  test('reversed originals and transfers', () {
    final reversed = Transaction.fromJson(
      _json(status: 'REVERSED', reversedBy: 't2'),
    );
    expect(reversed.isReversed, isTrue);
    expect(reversed.reversedById, 't2');
    expect(Transaction.fromJson(_json(type: 'TRANSFER')).flow, MoneyFlow.moved);
  });
}
