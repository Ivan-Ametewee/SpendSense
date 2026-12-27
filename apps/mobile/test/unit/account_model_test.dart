import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/accounts/domain/account.dart';
import 'package:spendsense/shared/enums/account_type.dart';
import 'package:spendsense/shared/models/money.dart';

void main() {
  test('reads the API account view', () {
    final a = Account.fromJson({
      'id': 'a1',
      'name': 'MTN MoMo',
      'accountType': 'MOBILE_MONEY',
      'currency': 'GHS',
      'openingBalance': '50000',
      'isActive': true,
      'balance': '-1250',
    });
    expect(a.type, AccountType.mobileMoney);
    expect(a.openingBalance, const Money(50000, 'GHS'));
    expect(a.balance, const Money(-1250, 'GHS'));
    expect(a.currency, 'GHS');
  });

  test('balance is optional (create/update responses)', () {
    final a = Account.fromJson({
      'id': 'a1',
      'name': 'Wallet',
      'accountType': 'CASH',
      'currency': 'GHS',
      'openingBalance': '0',
      'isActive': false,
    });
    expect(a.balance, isNull);
    expect(a.isActive, isFalse);
  });

  test('unknown account types fall back to Other', () {
    expect(AccountType.fromApi('CRYPTO'), AccountType.other);
  });
}
