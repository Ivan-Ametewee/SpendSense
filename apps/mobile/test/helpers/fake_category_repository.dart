import 'package:spendsense/features/categories/data/category_repository.dart';
import 'package:spendsense/features/categories/domain/category.dart';

Category testCategory(
  String id,
  String name, {
  CategoryKind kind = CategoryKind.expense,
  String icon = 'label',
  bool isDefault = true,
}) => Category(
  id: id,
  name: name,
  kind: kind,
  iconName: icon,
  isDefault: isDefault,
  isActive: true,
);

class FakeCategoryRepository implements CategoryRepository {
  FakeCategoryRepository([List<Category>? categories])
    : categories =
          categories ??
          [
            testCategory('c1', 'Transport', icon: 'directions_bus'),
            testCategory('c2', 'Food & groceries', icon: 'restaurant'),
            testCategory(
              'c3',
              'Salary',
              kind: CategoryKind.income,
              icon: 'payments',
            ),
          ];

  final List<Category> categories;
  final calls = <String>[];

  @override
  Future<List<Category>> list({CategoryKind? kind}) async =>
      categories.where((c) => kind == null || c.kind == kind).toList();

  @override
  Future<Category> create({
    required String name,
    required CategoryKind kind,
    String? iconName,
  }) async {
    calls.add('create $name ${kind.apiValue} ${iconName ?? '-'}');
    final c = testCategory(
      'c${categories.length + 1}',
      name.trim(),
      kind: kind,
      icon: iconName ?? 'label',
      isDefault: false,
    );
    categories.add(c);
    return c;
  }
}
