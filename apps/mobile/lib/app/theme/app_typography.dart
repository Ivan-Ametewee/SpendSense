import 'package:flutter/material.dart';

/// Type scale. Widgets use `Theme.of(context).textTheme` roles only.
abstract final class AppTypography {
  static const String fontFamily = 'Inter';

  /// Tabular figures keep digits aligned; use for every monetary value.
  static const List<FontFeature> tabularFigures = [
    FontFeature.tabularFigures(),
  ];

  static TextTheme textTheme({
    required Color primaryText,
    required Color secondaryText,
  }) {
    TextStyle style(
      double size,
      double lineHeight,
      FontWeight weight, {
      Color? color,
      List<FontFeature>? features,
    }) {
      return TextStyle(
        fontFamily: fontFamily,
        fontSize: size,
        height: lineHeight / size,
        fontWeight: weight,
        color: color ?? primaryText,
        fontFeatures: features,
        letterSpacing: 0,
      );
    }

    return TextTheme(
      displayLarge: style(57, 64, FontWeight.w600, features: tabularFigures),
      displayMedium: style(45, 52, FontWeight.w600, features: tabularFigures),
      displaySmall: style(36, 44, FontWeight.w600, features: tabularFigures),
      headlineLarge: style(32, 40, FontWeight.w600),
      headlineMedium: style(28, 36, FontWeight.w600),
      headlineSmall: style(24, 32, FontWeight.w600),
      titleLarge: style(22, 28, FontWeight.w600),
      titleMedium: style(16, 24, FontWeight.w600),
      titleSmall: style(14, 20, FontWeight.w600),
      bodyLarge: style(16, 24, FontWeight.w400),
      bodyMedium: style(14, 20, FontWeight.w400),
      bodySmall: style(12, 16, FontWeight.w400, color: secondaryText),
      labelLarge: style(14, 20, FontWeight.w500),
      labelMedium: style(12, 16, FontWeight.w500, color: secondaryText),
      labelSmall: style(11, 16, FontWeight.w500, color: secondaryText),
    );
  }
}
