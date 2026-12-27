import '../../core/errors/app_failure.dart';

/// Thrown when a successful response isn't shaped as the spec says.
const _malformed = AppFailure(FailureKind.unknown);

/// Reads `data` from a `{ "success": true, "data": ... }` body (spec §2.8).
T parseData<T>(Map<String, dynamic> body, T Function(Object? data) fromData) {
  if (body['success'] != true || !body.containsKey('data')) throw _malformed;
  try {
    return fromData(body['data']);
  } on AppFailure {
    rethrow;
  } catch (_) {
    throw _malformed;
  }
}

/// Reads a JSON object `data`.
T parseObject<T>(
  Map<String, dynamic> body,
  T Function(Map<String, dynamic> json) fromJson,
) => parseData(body, (d) {
  if (d is! Map<String, dynamic>) throw _malformed;
  return fromJson(d);
});

/// Cursor pagination metadata (spec §2.7).
class Pagination {
  const Pagination({
    required this.limit,
    required this.hasMore,
    this.nextCursor,
  });

  factory Pagination.fromJson(Map<String, dynamic> json) => Pagination(
    limit: json['limit'] as int,
    hasMore: json['hasMore'] as bool,
    nextCursor: json['nextCursor'] as String?,
  );

  final int limit;
  final bool hasMore;

  /// Opaque; pass back as `cursor` for the next page.
  final String? nextCursor;
}

/// One page of a collection.
class Paged<T> {
  const Paged({required this.items, required this.pagination});

  /// Reads `{ "success": true, "data": [...], "pagination": {...} }`.
  factory Paged.parse(
    Map<String, dynamic> body,
    T Function(Map<String, dynamic> json) fromItem,
  ) {
    final items = parseData(
      body,
      (d) => [for (final e in d! as List) fromItem(e as Map<String, dynamic>)],
    );
    final p = body['pagination'];
    if (p is! Map<String, dynamic>) throw _malformed;
    try {
      return Paged(items: items, pagination: Pagination.fromJson(p));
    } catch (_) {
      throw _malformed;
    }
  }

  final List<T> items;
  final Pagination pagination;
}

/// Every page of a short list (bounded, in case of a server bug).
Future<List<T>> fetchAll<T>(
  Future<Paged<T>> Function(String? cursor) page, {
  int maxPages = 10,
}) async {
  final items = <T>[];
  String? cursor;
  for (var i = 0; i < maxPages; i++) {
    final p = await page(cursor);
    items.addAll(p.items);
    cursor = p.pagination.nextCursor;
    if (!p.pagination.hasMore || cursor == null) break;
  }
  return items;
}
