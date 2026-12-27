import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/features/categories/data/category_repository.dart';
import 'package:spendsense/features/categories/domain/category.dart';

import '../helpers/fake_api.dart';

Map<String, Object?> _cat(
  String id, {
  String type = 'EXPENSE',
  String? icon = 'restaurant',
}) => {
  'id': id,
  'name': 'Food & groceries',
  'type': type,
  'icon': icon,
  'color': null,
  'description': null,
  'isDefault': true,
  'isActive': true,
};

void main() {
  test('reads categories and maps icon names', () {
    final c = Category.fromJson(_cat('c1'));
    expect(c.kind, CategoryKind.expense);
    expect(c.icon, Icons.restaurant);
    expect(
      Category.fromJson(_cat('c2', icon: 'unknown')).icon,
      Icons.label_outline,
    );
    expect(Category.fromJson(_cat('c3', icon: null)).icon, Icons.label_outline);
  });

  test('lists by kind and creates', () async {
    final (api, http) = fakeApi(
      (r) => r.method == 'GET'
          ? (200, ok([_cat('c1'), _cat('c2', type: 'INCOME')]))
          : (201, ok(_cat('c9'))),
    );
    final repo = ApiCategoryRepository(api);
    expect(await repo.list(), hasLength(2));
    await repo.list(kind: CategoryKind.income);
    await repo.create(
      name: ' Pets ',
      kind: CategoryKind.expense,
      iconName: 'pets',
    );
    expect(http.requests.map(route), [
      'GET /categories',
      'GET /categories?type=INCOME',
      'POST /categories',
    ]);
    expect(sentBody(http.requests.last), {
      'name': 'Pets',
      'type': 'EXPENSE',
      'icon': 'pets',
    });
  });
}
