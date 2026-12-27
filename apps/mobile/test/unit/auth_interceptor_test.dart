import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/core/network/network_providers.dart';
import 'package:spendsense/core/security/access_token_source.dart';

import '../helpers/fake_http_adapter.dart';

class _Tokens implements AccessTokenSource {
  _Tokens(this.token, {this.next});

  String? token;
  final String? next;
  int refreshes = 0;
  int expired = 0;

  @override
  Future<String?> accessToken() async => token;

  @override
  Future<String?> refresh() async {
    refreshes++;
    token = next;
    return next;
  }

  @override
  Future<void> sessionExpired() async => expired++;
}

(ProviderContainer, FakeHttpAdapter) _setup(
  AccessTokenSource tokens,
  (int, Object?) Function(String? auth) answer,
) {
  final c = ProviderContainer(
    overrides: [accessTokenSourceProvider.overrideWithValue(tokens)],
  );
  final adapter = FakeHttpAdapter(
    (r) => answer(r.headers['Authorization'] as String?),
  );
  c.read(dioProvider).httpClientAdapter = adapter;
  return (c, adapter);
}

const _ok = (200, {'success': true});
const _denied = (
  401,
  {
    'success': false,
    'error': {'code': 'UNAUTHORIZED', 'message': 'no'},
  },
);

void main() {
  test('adds the bearer token', () async {
    final (c, http) = _setup(_Tokens('t1'), (_) => _ok);
    addTearDown(c.dispose);
    await c.read(apiClientProvider).get('/users/me');
    expect(http.requests.single.headers['Authorization'], 'Bearer t1');
  });

  test('signed out: no Authorization header', () async {
    final (c, http) = _setup(const SignedOutTokenSource(), (_) => _denied);
    addTearDown(c.dispose);
    await expectLater(
      c.read(apiClientProvider).get('/users/me'),
      throwsA(
        isA<AppFailure>().having(
          (f) => f.kind,
          'kind',
          FailureKind.unauthorized,
        ),
      ),
    );
    expect(http.requests.single.headers.containsKey('Authorization'), isFalse);
  });

  test('renews an expired token once and retries', () async {
    final tokens = _Tokens('old', next: 'new');
    final (c, http) = _setup(
      tokens,
      (auth) => auth == 'Bearer new' ? _ok : _denied,
    );
    addTearDown(c.dispose);
    expect(await c.read(apiClientProvider).get('/users/me'), {'success': true});
    expect(tokens.refreshes, 1);
    expect(tokens.expired, 0);
    expect(http.sentHeaders.map((h) => h['Authorization']), [
      'Bearer old',
      'Bearer new',
    ]);
  });

  test('ends the session when renewal fails', () async {
    final tokens = _Tokens('old');
    final (c, _) = _setup(tokens, (_) => _denied);
    addTearDown(c.dispose);
    await expectLater(
      c.read(apiClientProvider).get('/users/me'),
      throwsA(
        isA<AppFailure>().having(
          (f) => f.kind,
          'kind',
          FailureKind.unauthorized,
        ),
      ),
    );
    expect(tokens.expired, 1);
  });

  test('ends the session when the renewed token is rejected too', () async {
    final tokens = _Tokens('old', next: 'new');
    final (c, http) = _setup(tokens, (_) => _denied);
    addTearDown(c.dispose);
    await expectLater(
      c.read(apiClientProvider).get('/x'),
      throwsA(isA<AppFailure>()),
    );
    expect(tokens.refreshes, 1);
    expect(tokens.expired, 1);
    expect(http.requests, hasLength(2));
  });

  test('concurrent 401s share one renewal', () async {
    final tokens = _Tokens('old', next: 'new');
    final (c, _) = _setup(
      tokens,
      (auth) => auth == 'Bearer new' ? _ok : _denied,
    );
    addTearDown(c.dispose);
    final api = c.read(apiClientProvider);
    await Future.wait([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(tokens.refreshes, 1);
  });
}
