import 'package:flutter/material.dart';

/// Raw colour tokens. Widgets should read colours from the theme
/// (`Theme.of(context).colorScheme` or [FinanceColors]), not from here.
abstract final class AppColors {
  static const Color primary = Color(
    0xFF0F766E,
  ); // deep teal: brand, primary actions
  static const Color onPrimary = Color(0xFFFFFFFF);
  static const Color secondary = Color(
    0xFF4338CA,
  ); // indigo: forecasts, projections
  static const Color onSecondary = Color(0xFFFFFFFF);
  static const Color tertiary = Color(
    0xFFB45309,
  ); // amber: estimates, needs attention
  static const Color onTertiary = Color(0xFFFFFFFF);
  static const Color error = Color(
    0xFFB91C1C,
  ); // real negative balances and errors only
  static const Color onError = Color(0xFFFFFFFF);

  static const Color surface = Color(0xFFFAFAF9);
  static const Color surfaceContainer = Color(0xFFF1F5F4);
  static const Color surfaceContainerLowest = Color(0xFFFFFFFF); // input fields
  static const Color onSurface = Color(0xFF1C1917);
  static const Color onSurfaceVariant = Color(0xFF57534E);
  static const Color outline = Color(0xFFA8A29E);
  static const Color outlineVariant = Color(0xFFE7E5E4);

  static const Color income = Color(0xFF15803D);
  static const Color hypothetical = Color(
    0xFF7C3AED,
  ); // violet: what-if scenarios
  static const Color success = Color(0xFF15803D);
}
