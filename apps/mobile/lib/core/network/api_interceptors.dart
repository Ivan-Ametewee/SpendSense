import 'package:dio/dio.dart';

import '../security/access_token_source.dart';

/// Adds the bearer token (API spec §2.3). On a 401 it renews the token
/// once and retries; if that fails the session has expired. Concurrent
/// 401s share one renewal.
class AuthInterceptor extends Interceptor {
  AuthInterceptor(this._dio, this._tokens);

  final Dio _dio;
  final AccessTokenSource _tokens;

  static const _retried = 'auth_retried';
  Future<String?>? _renewing;

  Future<String?> _renew() =>
      _renewing ??= _tokens.refresh().whenComplete(() => _renewing = null);

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await _tokens.accessToken();
    if (token != null) options.headers['Authorization'] = 'Bearer $token';
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final request = err.requestOptions;
    final hadToken = request.headers.containsKey('Authorization');
    if (err.response?.statusCode != 401 || !hadToken) {
      return handler.next(err);
    }
    if (request.extra[_retried] == true) {
      await _tokens.sessionExpired();
      return handler.next(err);
    }
    // Already renewed by another request: just retry with the new token.
    final current = await _tokens.accessToken();
    final sent = request.headers['Authorization'];
    final fresh = current != null && sent != 'Bearer $current'
        ? current
        : await _renew();
    if (fresh == null) {
      await _tokens.sessionExpired();
      return handler.next(err);
    }
    request.headers['Authorization'] = 'Bearer $fresh';
    request.extra[_retried] = true;
    try {
      handler.resolve(await _dio.fetch<dynamic>(request));
    } on DioException catch (e) {
      handler.next(e);
    }
  }
}
