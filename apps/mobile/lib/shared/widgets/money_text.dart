import 'package:flutter/material.dart';

import '../../app/theme/app_spacing.dart';
import '../../app/theme/app_typography.dart';
import '../../app/theme/finance_colors.dart';
import '../../core/formatting/money_formatter.dart';
import '../models/money.dart';

/// How an amount reads (UI skill §3).
enum MoneyTone {
  /// A balance: negative is shown in the error colour with an icon.
  balance,

  /// Money in: `+GH₵500.00` in the income colour.
  income,

  /// Money out: `−GH₵120.00` in the normal text colour (not red).
  expense,
}

/// The one way to show an amount. Tabular figures, a true minus sign,
/// and meaning never by colour alone.
class MoneyText extends StatelessWidget {
  const MoneyText(
    this.money, {
    super.key,
    this.style,
    this.tone = MoneyTone.balance,
  });

  final Money money;
  final TextStyle? style;
  final MoneyTone tone;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final base = (style ?? theme.textTheme.bodyLarge ?? const TextStyle())
        .copyWith(fontFeatures: AppTypography.tabularFigures);
    final abs = Money(money.minor.abs(), money.currency);
    final (text, color, warn) = switch (tone) {
      MoneyTone.income => (
        MoneyFormatter.format(abs, showPlus: true),
        context.financeColors.income,
        false,
      ),
      MoneyTone.expense => (
        abs.minor == 0
            ? MoneyFormatter.format(abs)
            : '$minusSign${MoneyFormatter.format(abs)}',
        context.financeColors.expense,
        false,
      ),
      MoneyTone.balance => (
        MoneyFormatter.format(money),
        money.isNegative ? theme.colorScheme.error : base.color,
        money.isNegative,
      ),
    };
    final spoken = switch (tone) {
      MoneyTone.income => MoneyFormatter.spoken(abs),
      MoneyTone.expense =>
        abs.minor == 0
            ? MoneyFormatter.spoken(abs)
            : 'minus ${MoneyFormatter.spoken(abs)}',
      MoneyTone.balance => MoneyFormatter.spoken(money),
    };
    final label = Text(text, style: base.copyWith(color: color));
    return Semantics(
      label: spoken,
      excludeSemantics: true,
      child: warn
          ? Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.warning_amber_rounded,
                  size: (base.fontSize ?? 16) * 1.1,
                  color: color,
                ),
                const SizedBox(width: AppSpacing.xs),
                Flexible(child: label),
              ],
            )
          : label,
    );
  }
}
