import '../../../shared/models/money.dart';

/// Task 12.1.7: the user's position in their main currency, as the
/// server calculated it (spec §15.1). The app shows, never computes.
class FinancialOverview {
  const FinancialOverview({
    required this.inAccounts,
    required this.savings,
    required this.available,
    required this.upcomingBills,
    required this.billsUntil,
    required this.incomeThisMonth,
    required this.spentThisMonth,
  });

  factory FinancialOverview.fromJson(Map<String, dynamic> json) {
    final c = json['currency'] as String;
    Money m(String key) => Money.parse(json[key], c);
    return FinancialOverview(
      inAccounts: m('totalLiquidAssets'),
      savings: m('totalSavings'),
      available: m('availableFunds'),
      upcomingBills: m('upcomingObligations'),
      billsUntil: DateTime.parse(json['obligationsUntil'] as String),
      incomeThisMonth: m('incomeThisMonth'),
      spentThisMonth: m('expensesThisMonth'),
    );
  }

  /// Cash, bank and Mobile Money (not savings).
  final Money inAccounts;
  final Money savings;

  /// [inAccounts] minus bills due up to [billsUntil].
  final Money available;
  final Money upcomingBills;
  final DateTime billsUntil;
  final Money incomeThisMonth;
  final Money spentThisMonth;
}
