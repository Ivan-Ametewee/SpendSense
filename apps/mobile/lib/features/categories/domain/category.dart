import 'package:flutter/material.dart';

/// Whether a category is for money in or money out.
enum CategoryKind {
  income('INCOME'),
  expense('EXPENSE');

  const CategoryKind(this.apiValue);
  final String apiValue;

  static CategoryKind fromApi(String v) =>
      v == 'INCOME' ? CategoryKind.income : CategoryKind.expense;
}

/// A transaction category: a system default or one the user made.
class Category {
  const Category({
    required this.id,
    required this.name,
    required this.kind,
    required this.isDefault,
    required this.isActive,
    this.iconName,
  });

  factory Category.fromJson(Map<String, dynamic> json) => Category(
    id: json['id'] as String,
    name: json['name'] as String,
    kind: CategoryKind.fromApi(json['type'] as String),
    iconName: json['icon'] as String?,
    isDefault: json['isDefault'] as bool,
    isActive: json['isActive'] as bool,
  );

  /// The API view again, for the offline cache (round-trips [fromJson]).
  Map<String, Object?> toJson() => {
    'id': id,
    'name': name,
    'type': kind.apiValue,
    'icon': iconName,
    'isDefault': isDefault,
    'isActive': isActive,
  };

  final String id;
  final String name;
  final CategoryKind kind;

  /// A Material icon name from the API, e.g. "restaurant".
  final String? iconName;
  final bool isDefault;
  final bool isActive;

  IconData get icon => categoryIcons[iconName] ?? Icons.label_outline;
}

/// Icons for the API's icon names: the defaults, plus the choices
/// offered for custom categories.
const categoryIcons = <String, IconData>{
  'payments': Icons.payments_outlined,
  'storefront': Icons.storefront_outlined,
  'handyman': Icons.handyman_outlined,
  'family_restroom': Icons.family_restroom,
  'redeem': Icons.redeem,
  'savings': Icons.savings_outlined,
  'add_circle': Icons.add_circle_outline,
  'restaurant': Icons.restaurant,
  'directions_bus': Icons.directions_bus_outlined,
  'home': Icons.home_outlined,
  'bolt': Icons.bolt,
  'smartphone': Icons.smartphone,
  'receipt_long': Icons.receipt_long_outlined,
  'school': Icons.school_outlined,
  'medical_services': Icons.medical_services_outlined,
  'diversity_3': Icons.diversity_3_outlined,
  'volunteer_activism': Icons.volunteer_activism_outlined,
  'checkroom': Icons.checkroom,
  'celebration': Icons.celebration_outlined,
  'more_horiz': Icons.more_horiz,
  'shopping_cart': Icons.shopping_cart_outlined,
  'local_gas_station': Icons.local_gas_station_outlined,
  'pets': Icons.pets_outlined,
  'fitness_center': Icons.fitness_center,
  'child_care': Icons.child_care,
  'work': Icons.work_outline,
  'flight': Icons.flight,
  'label': Icons.label_outline,
};
