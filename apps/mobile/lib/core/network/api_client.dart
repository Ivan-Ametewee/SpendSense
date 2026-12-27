import 'package:dio/dio.dart';

import '../errors/app_failure.dart';
import 'api_exceptions.dart';

/// The one way features talk to the SpendSense API. Every call returns
/// the decoded JSON body or throws an [AppFailure]; nothing else leaks.
class ApiClient {
  ApiClient(this._dio);

  final Dio _dio;

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) => _send(() => _dio.get<dynamic>(path, queryParameters: _clean(query)));

  Future<Map<String, dynamic>> post(
    String path, {
    Object? body,
    String? idempotencyKey,
  }) => _send(
    () => _dio.post<dynamic>(
      path,
      data: body,
      options: _idempotent(idempotencyKey),
    ),
  );

  Future<Map<String, dynamic>> patch(String path, {Object? body}) =>
      _send(() => _dio.patch<dynamic>(path, data: body));

  Future<Map<String, dynamic>> delete(String path) =>
      _send(() => _dio.delete<dynamic>(path));

  Future<Map<String, dynamic>> _send(
    Future<Response<dynamic>> Function() call,
  ) async {
    try {
      final res = await call();
      final body = res.data;
      if (body is Map<String, dynamic>) return body;
      if (body == null || body == '') return const {};
      throw const AppFailure(FailureKind.unknown);
    } on DioException catch (e) {
      throw failureFromDio(e);
    }
  }

  static Options? _idempotent(String? key) =>
      key == null ? null : Options(headers: {'Idempotency-Key': key});

  /// Drops null query values so optional filters can be passed as-is.
  static Map<String, dynamic>? _clean(Map<String, dynamic>? q) => q == null
      ? null
      : {
          for (final e in q.entries)
            if (e.value != null) e.key: e.value,
        };
}
