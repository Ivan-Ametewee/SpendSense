/// App-wide constants shared by features.
abstract final class AppConstants {
  static const appName = 'SpendSense';

  /// Defaults the backend also applies to new users.
  static const defaultCurrency = 'GHS';
  static const defaultTimezone = 'Africa/Accra';

  /// Cursor pagination (API spec §2.7).
  static const defaultPageSize = 20;
  static const maxPageSize = 100;

  static const connectTimeout = Duration(seconds: 10);
  static const receiveTimeout = Duration(seconds: 30);
}

/// Display metadata for a currency. Amounts are integer minor units.
class CurrencyInfo {
  const CurrencyInfo({
    required this.code,
    required this.symbol,
    required this.name,
    this.decimals = 2,
  });

  final String code;
  final String symbol;
  final String name;
  final int decimals;
}

/// Currencies the app can show. Only GHS accounts are supported for now.
abstract final class Currencies {
  static const ghs = CurrencyInfo(
    code: 'GHS',
    symbol: 'GH₵',
    name: 'Ghanaian cedi',
  );

  static const supported = [ghs];

  /// Metadata for [code]; unknown codes show the code itself as symbol.
  static CurrencyInfo of(String code) => supported.firstWhere(
    (c) => c.code == code,
    orElse: () => CurrencyInfo(code: code, symbol: '$code ', name: code),
  );
}
