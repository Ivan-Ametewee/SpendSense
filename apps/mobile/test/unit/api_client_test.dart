import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/core/network/api_client.dart';

import '../helpers/fake_http_adapter.dart';

(ApiClient, FakeHttpAdapter) _client(
  (int, Object?) Function(RequestOptions) handler,
) {
  final adapter = FakeHttpAdapter(handler);
  final dio = Dio(BaseOptions(baseUrl: 'http://api.test/api/v1'))
    ..httpClientAdapter = adapter;
  return (ApiClient(dio), adapter);
}

void main() {
  test('returns the decoded body', () async {
    final (api, http) = _client(
      (_) => (
        200,
        {
          'success': true,
          'data': {'a': 1},
        },
      ),
    );
    expect(await api.get('/x', query: {'limit': 20, 'cursor': null}), {
      'success': true,
      'data': {'a': 1},
    });
    expect(
      http.requests.single.uri.toString(),
      'http://api.test/api/v1/x?limit=20',
    );
  });

  test('sends the idempotency key on posts', () async {
    final (api, http) = _client((_) => (201, {'success': true, 'data': {}}));
    await api.post('/transactions', body: {'a': 1}, idempotencyKey: 'k-1');
    expect(http.requests.single.headers['Idempotency-Key'], 'k-1');
  });

  test('maps the error envelope to an AppFailure', () async {
    final (api, _) = _client(
      (_) => (
        400,
        {
          'success': false,
          'error': {
            'code': 'VALIDATION_ERROR',
            'message': 'The supplied information is invalid.',
            'details': [
              {
                'field': 'amount',
                'message': 'Amount must be greater than zero.',
              },
            ],
            'requestId': 'r-1',
          },
        },
      ),
    );
    await expectLater(
      api.post('/transactions', body: {}),
      throwsA(
        isA<AppFailure>()
            .having((f) => f.kind, 'kind', FailureKind.validation)
            .having((f) => f.requestId, 'requestId', 'r-1')
            .having(
              (f) => f.fieldMessage('amount'),
              'amount',
              'Amount must be greater than zero.',
            ),
      ),
    );
  });

  test('a non-JSON server error is still a calm failure', () async {
    final (api, _) = _client((_) => (502, null));
    await expectLater(
      api.get('/x'),
      throwsA(
        isA<AppFailure>().having(
          (f) => f.kind,
          'kind',
          FailureKind.unavailable,
        ),
      ),
    );
  });

  test('connection problems are offline failures', () async {
    final (api, _) = _client(
      (r) => throw DioException.connectionError(
        requestOptions: r,
        reason: 'host unreachable',
      ),
    );
    await expectLater(
      api.get('/x'),
      throwsA(
        isA<AppFailure>().having((f) => f.kind, 'kind', FailureKind.network),
      ),
    );
  });
}
