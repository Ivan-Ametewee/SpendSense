import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/config/app_config.dart';
import 'package:spendsense/core/network/network_providers.dart';

import '../helpers/fake_http_adapter.dart';

void main() {
  test('defaults to the local development API', () {
    expect(
      AppConfig.fromEnvironment().apiBaseUrl,
      'http://localhost:3000/api/v1',
    );
  });

  test('normalises trailing slashes', () {
    expect(
      AppConfig.normalizeBaseUrl(' https://api.example.com/api/v1// '),
      'https://api.example.com/api/v1',
    );
  });

  test('the API client calls the configured base URL', () async {
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(
          const AppConfig(apiBaseUrl: 'https://api.example.com/api/v1'),
        ),
      ],
    );
    addTearDown(container.dispose);
    final adapter = FakeHttpAdapter((_) => (200, {'success': true}));
    container.read(dioProvider).httpClientAdapter = adapter;
    await container.read(apiClientProvider).get('/users/me');
    final sent = adapter.requests.single;
    expect(sent.uri.toString(), 'https://api.example.com/api/v1/users/me');
    expect(sent.headers['Accept'], 'application/json');
    expect(sent.connectTimeout, isNot(Duration.zero));
    expect(sent.receiveTimeout, isA<Duration>());
    expect(container.read(dioProvider), isA<Dio>());
  });
}
