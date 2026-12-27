import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../data/category_repository.dart';
import '../../domain/category.dart';

final categoryRepositoryProvider = Provider<CategoryRepository>(
  (ref) => ApiCategoryRepository(ref.watch(apiClientProvider)),
);

/// Task 11.3.3: active categories (all kinds), for pickers and labels.
final categoriesProvider = FutureProvider.autoDispose<List<Category>>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(categoryRepositoryProvider).list();
});

/// Task 11.3.5: creating a category refreshes every picker.
class CategoryActions {
  CategoryActions(this._ref);

  final Ref _ref;

  Future<Category> create({
    required String name,
    required CategoryKind kind,
    String? iconName,
  }) async {
    final c = await _ref
        .read(categoryRepositoryProvider)
        .create(name: name, kind: kind, iconName: iconName);
    _ref.invalidate(categoriesProvider);
    return c;
  }
}

final categoryActionsProvider = Provider<CategoryActions>(CategoryActions.new);
