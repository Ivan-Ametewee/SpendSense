/// Form validators for `TextFormField.validator`: null means valid,
/// otherwise a plain-language message shown under the field.
typedef Validator = String? Function(String? value);

abstract final class Validators {
  /// Runs [validators] in order and returns the first problem.
  static Validator all(List<Validator> validators) => (value) {
    for (final v in validators) {
      final problem = v(value);
      if (problem != null) return problem;
    }
    return null;
  };

  static Validator required([String message = 'This is required.']) =>
      (value) => (value == null || value.trim().isEmpty) ? message : null;

  static Validator maxLength(int max, [String? message]) =>
      (value) => (value != null && value.trim().length > max)
      ? (message ?? 'Use $max characters or fewer.')
      : null;

  static final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

  static String? email(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return 'Enter your email address.';
    return _email.hasMatch(v) ? null : 'Enter a valid email address.';
  }

  static const minPasswordLength = 8;

  static String? password(String? value) {
    final v = value ?? '';
    if (v.isEmpty) return 'Enter a password.';
    if (v.length < minPasswordLength) {
      return 'Use at least $minPasswordLength characters.';
    }
    return null;
  }

  /// Confirms a repeated password matches [original].
  static Validator matches(String Function() original) =>
      (value) => value == original() ? null : "The passwords don't match.";

  /// A money amount typed in major units ("1,250.50").
  static Validator amount({bool allowZero = false, int decimals = 2}) =>
      (value) {
        final v = value?.trim() ?? '';
        if (v.isEmpty) return 'Enter an amount.';
        final minor = parseAmount(v, decimals: decimals);
        if (minor == null) return 'Enter an amount like 150 or 150.50.';
        if (minor < 0) return "The amount can't be negative.";
        if (minor == 0 && !allowZero) {
          return 'Enter an amount greater than zero.';
        }
        return null;
      };

  /// Parses typed major units into integer minor units without doubles:
  /// "1,250.5" -> 125050. Null if it isn't a valid amount.
  static int? parseAmount(String text, {int decimals = 2}) {
    final t = text.trim().replaceAll(',', '').replaceAll(' ', '');
    final m = RegExp(r'^(-)?(\d+)(?:\.(\d*))?$').firstMatch(t);
    if (m == null) return null;
    final fraction = m.group(3) ?? '';
    if (fraction.length > decimals) return null;
    final whole = m.group(2)!;
    if (whole.length > 15) return null; // far beyond any real amount
    final minor =
        int.parse(whole) * _pow10(decimals) +
        (fraction.isEmpty ? 0 : int.parse(fraction.padRight(decimals, '0')));
    return m.group(1) == null ? minor : -minor;
  }

  /// The inverse of [parseAmount], for prefilling a field:
  /// 125050 -> "1250.50".
  static String amountText(int minor, {int decimals = 2}) {
    if (decimals == 0) return '$minor';
    final p = _pow10(decimals);
    final sign = minor < 0 ? '-' : '';
    final m = minor.abs();
    return '$sign${m ~/ p}.${(m % p).toString().padLeft(decimals, '0')}';
  }

  static int _pow10(int n) {
    var r = 1;
    for (var i = 0; i < n; i++) {
      r *= 10;
    }
    return r;
  }
}
