import 'package:flutter/widgets.dart';

/// 4dp spacing grid.
abstract final class AppSpacing {
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;
  static const double xxxl = 48;

  /// Horizontal padding for screen content.
  static const EdgeInsets screen = EdgeInsets.symmetric(horizontal: lg);

  /// Minimum tap target size.
  static const double minTapTarget = 48;

  /// Height of primary form buttons.
  static const double buttonHeight = 52;
}

abstract final class AppRadius {
  static const double sm = 8; // chips, inputs
  static const double md = 12; // cards, buttons
  static const double lg = 20; // bottom sheets, hero card
  static const double full = 999; // pills, avatars

  static const BorderRadius smAll = BorderRadius.all(Radius.circular(sm));
  static const BorderRadius mdAll = BorderRadius.all(Radius.circular(md));
  static const BorderRadius lgAll = BorderRadius.all(Radius.circular(lg));
}
