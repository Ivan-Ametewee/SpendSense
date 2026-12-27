import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/constants/app_constants.dart';

void main() {
  test('defaults match the backend', () {
    expect(AppConstants.defaultCurrency, 'GHS');
    expect(AppConstants.defaultTimezone, 'Africa/Accra');
    expect(AppConstants.maxPageSize, 100);
  });

  test('currency metadata', () {
    expect(Currencies.of('GHS').symbol, 'GH₵');
    expect(Currencies.of('GHS').decimals, 2);
    expect(Currencies.of('USD').symbol, 'USD ');
  });
}
