import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/formatting/money_formatter.dart';
import 'package:spendsense/shared/models/money.dart';

String f(int minor, {bool plus = false}) =>
    MoneyFormatter.format(Money(minor, 'GHS'), showPlus: plus);

void main() {
  test('formats minor units exactly', () {
    expect(f(125050), 'GH₵1,250.50');
    expect(f(0), 'GH₵0.00');
    expect(f(7), 'GH₵0.07');
    expect(f(100000000), 'GH₵1,000,000.00');
    expect(f(-550), '\u2212GH₵5.50');
    expect(f(50000, plus: true), '+GH₵500.00');
    expect(f(0, plus: true), 'GH₵0.00');
    expect(f(9007199254740993), 'GH₵90,071,992,547,409.93');
  });

  test('reads well aloud', () {
    expect(
      MoneyFormatter.spoken(const Money(-550, 'GHS')),
      'minus 5.50 Ghanaian cedi',
    );
    expect(
      MoneyFormatter.spoken(const Money(125050, 'GHS')),
      '1250.50 Ghanaian cedi',
    );
  });
}
