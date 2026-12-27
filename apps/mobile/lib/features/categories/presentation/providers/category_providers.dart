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
