/// An amount in integer minor units (pesewas for GHS) with its currency.
/// The API sends amounts as strings (spec §2.5); never use doubles.
class Money {
  const Money(this.minor, this.currency);

  /// Parses an API amount string like "15000" (GH₵150.00).
  factory Money.parse(Object? amount, String currency) {
    if (amount is! String) {
      throw FormatException('Amount must be a string: $amount');
    }
    return Money(int.parse(amount), currency);
  }

  /// Reads `{"amount": "15000", "currency": "GHS"}`-style JSON fields.
  factory Money.fromJson(
    Map<String, dynamic> json, {
    String amountKey = 'amount',
    String currencyKey = 'currency',
  }) => Money.parse(json[amountKey], json[currencyKey] as String);

  final int minor;
  final String currency;

  bool get isNegative => minor < 0;

  /// The API form of the amount.
  String toApi() => minor.toString();

  @override
  bool operator ==(Object other) =>
      other is Money && other.minor == minor && other.currency == currency;

  @override
  int get hashCode => Object.hash(minor, currency);

  @override
  String toString() => 'Money($minor $currency)';
}
