import 'package:flutter/material.dart';

import 'app_colors.dart';

/// Semantic colours for financial meaning, available via
/// `Theme.of(context).extension<FinanceColors>()!` or `context.financeColors`.
@immutable
class FinanceColors extends ThemeExtension<FinanceColors> {
  const FinanceColors({
    required this.income,
    required this.expense,
    required this.confirmed,
    required this.estimated,
    required this.forecast,
    required this.hypothetical,
    required this.negative,
    required this.success,
  });

  final Color income;

  /// Expenses are normal life, so they use the regular text colour, not red.
  final Color expense;
  final Color confirmed;
  final Color estimated;
  final Color forecast;
  final Color hypothetical;

  /// Actual or projected negative balances.
  final Color negative;
  final Color success;

  static const light = FinanceColors(
    income: AppColors.income,
    expense: AppColors.onSurface,
    confirmed: AppColors.primary,
    estimated: AppColors.tertiary,
    forecast: AppColors.secondary,
    hypothetical: AppColors.hypothetical,
    negative: AppColors.error,
    success: AppColors.success,
  );

  @override
  FinanceColors copyWith({
    Color? income,
    Color? expense,
    Color? confirmed,
    Color? estimated,
    Color? forecast,
    Color? hypothetical,
    Color? negative,
    Color? success,
  }) {
    return FinanceColors(
      income: income ?? this.income,
      expense: expense ?? this.expense,
      confirmed: confirmed ?? this.confirmed,
      estimated: estimated ?? this.estimated,
      forecast: forecast ?? this.forecast,
      hypothetical: hypothetical ?? this.hypothetical,
      negative: negative ?? this.negative,
      success: success ?? this.success,
    );
  }

  @override
  FinanceColors lerp(FinanceColors? other, double t) {
    if (other == null) return this;
    return FinanceColors(
      income: Color.lerp(income, other.income, t)!,
      expense: Color.lerp(expense, other.expense, t)!,
      confirmed: Color.lerp(confirmed, other.confirmed, t)!,
      estimated: Color.lerp(estimated, other.estimated, t)!,
      forecast: Color.lerp(forecast, other.forecast, t)!,
      hypothetical: Color.lerp(hypothetical, other.hypothetical, t)!,
      negative: Color.lerp(negative, other.negative, t)!,
      success: Color.lerp(success, other.success, t)!,
    );
  }
}

extension FinanceColorsContext on BuildContext {
  FinanceColors get financeColors => Theme.of(this).extension<FinanceColors>()!;
}
