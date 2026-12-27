import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/category.dart';

/// Categories API (spec §7).
abstract interface class CategoryRepository {
  /// Active categories (defaults and the user's own) of [kind], or all.
  Future<List<Category>> list({CategoryKind? kind});

  Future<Category> create({
    required String name,
    required CategoryKind kind,
    String? iconName,
  });
}

class ApiCategoryRepository implements CategoryRepository {
  ApiCategoryRepository(this._api);

  final ApiClient _api;

  @override
  Future<List<Category>> list({CategoryKind? kind}) async {
    final body = await _api.get('/categories', query: {'type': kind?.apiValue});
    return parseData(
      body,
      (d) => [
        for (final c in d! as List)
          Category.fromJson(c as Map<String, dynamic>),
      ],
    );
  }

  @override
  Future<Category> create({
    required String name,
    required CategoryKind kind,
    String? iconName,
  }) async => parseObject(
    await _api.post(
      '/categories',
      body: {'name': name.trim(), 'type': kind.apiValue, 'icon': ?iconName},
    ),
    Category.fromJson,
  );
}
