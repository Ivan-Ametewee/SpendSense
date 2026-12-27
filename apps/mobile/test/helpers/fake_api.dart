import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:spendsense/core/network/api_client.dart';

import 'fake_http_adapter.dart';

/// An ApiClient answering from [handler], and the adapter recording calls.
(ApiClient, FakeHttpAdapter) fakeApi(
  (int, Object?) Function(RequestOptions request) handler,
) {
  final http = FakeHttpAdapter(handler);
  final dio = Dio(BaseOptions(baseUrl: 'http://api.test/api/v1'))
    ..httpClientAdapter = http;
  return (ApiClient(dio), http);
}

/// `{"success": true, "data": data}`.
Map<String, Object?> ok(Object? data) => {'success': true, 'data': data};

/// "METHOD /path?query" of a recorded request.
String route(RequestOptions r) =>
    '${r.method} ${r.uri.path.replaceFirst('/api/v1', '')}'
    '${r.uri.query.isEmpty ? '' : '?${r.uri.query}'}';

/// The decoded JSON body of a recorded request.
Object? sentBody(RequestOptions r) =>
    r.data is String ? jsonDecode(r.data as String) : r.data;
