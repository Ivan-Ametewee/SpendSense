import '../../shared/models/money.dart';
import '../constants/app_constants.dart';

/// The true minus sign, used for negative amounts.
const minusSign = '\u2212';

/// Formats integer minor units for display: `GH₵1,250.00`, `−GH₵5.50`.
/// Integer arithmetic only.
abstract final class MoneyFormatter {
  static String format(Money money, {bool showPlus = false}) {
    final info = Currencies.of(money.currency);
    final sign = money.minor < 0
        ? minusSign
        : (showPlus && money.minor > 0 ? '+' : '');
    return '$sign${info.symbol}${_digits(money.minor.abs(), info.decimals)}';
  }

  /// Words for screen readers: "minus 5.50 Ghanaian cedi".
  static String spoken(Money money) {
    final info = Currencies.of(money.currency);
    final sign = money.minor < 0 ? 'minus ' : '';
    return '$sign${_digits(money.minor.abs(), info.decimals, group: false)} ${info.name}';
  }

  static String _digits(int abs, int decimals, {bool group = true}) {
    var unit = 1;
    for (var i = 0; i < decimals; i++) {
      unit *= 10;
    }
    final whole = (abs ~/ unit).toString();
    final grouped = group ? _group(whole) : whole;
    if (decimals == 0) return grouped;
    return '$grouped.${(abs % unit).toString().padLeft(decimals, '0')}';
  }

  static String _group(String digits) {
    final out = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) out.write(',');
      out.write(digits[i]);
    }
    return out.toString();
  }
}
