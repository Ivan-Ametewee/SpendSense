import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/utils/validators.dart';

void main() {
  test('required and max length', () {
    expect(Validators.required()('  '), 'This is required.');
    expect(Validators.required()('x'), isNull);
    expect(Validators.maxLength(3)('abcd'), 'Use 3 characters or fewer.');
    expect(Validators.maxLength(3)('abc'), isNull);
  });

  test('email', () {
    expect(Validators.email(''), 'Enter your email address.');
    expect(Validators.email('ama@'), 'Enter a valid email address.');
    expect(Validators.email(' ama@example.com '), isNull);
  });

  test('password and confirmation', () {
    expect(Validators.password(''), 'Enter a password.');
    expect(Validators.password('short'), 'Use at least 8 characters.');
    expect(Validators.password('long enough'), isNull);
    expect(Validators.matches(() => 'a')('b'), "The passwords don't match.");
    expect(Validators.matches(() => 'a')('a'), isNull);
  });

  test('all returns the first problem', () {
    final v = Validators.all([Validators.required(), Validators.maxLength(2)]);
    expect(v(''), 'This is required.');
    expect(v('abc'), 'Use 2 characters or fewer.');
    expect(v('ab'), isNull);
  });

  test('parses amounts to minor units exactly', () {
    expect(Validators.parseAmount('1,250.5'), 125050);
    expect(Validators.parseAmount('150'), 15000);
    expect(Validators.parseAmount('0.07'), 7);
    expect(Validators.parseAmount('19.99'), 1999);
    expect(Validators.parseAmount('-5.50'), -550);
    expect(Validators.parseAmount('10.'), 1000);
    expect(Validators.parseAmount('1.234'), isNull);
    expect(Validators.parseAmount('abc'), isNull);
    expect(Validators.parseAmount('1e3'), isNull);
  });

  test('amount messages', () {
    final v = Validators.amount();
    expect(v(''), 'Enter an amount.');
    expect(v('12.345'), 'Enter an amount like 150 or 150.50.');
    expect(v('0'), 'Enter an amount greater than zero.');
    expect(v('-1'), "The amount can't be negative.");
    expect(v('150.50'), isNull);
    expect(Validators.amount(allowZero: true)('0'), isNull);
  });

  test('amountText is the inverse of parseAmount', () {
    expect(Validators.amountText(125050), '1250.50');
    expect(Validators.amountText(5), '0.05');
    expect(Validators.amountText(-150), '-1.50');
    expect(Validators.amountText(300, decimals: 0), '300');
    for (final m in [0, 1, 99, 100, 123456789]) {
      expect(Validators.parseAmount(Validators.amountText(m)), m);
    }
  });
}
