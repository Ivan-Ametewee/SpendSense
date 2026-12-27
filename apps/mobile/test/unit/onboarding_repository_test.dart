import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/network/api_client.dart';
import 'package:spendsense/features/onboarding/data/onboarding_repository.dart';
import 'package:spendsense/features/onboarding/domain/onboarding_draft.dart';
import 'package:spendsense/shared/enums/account_type.dart';

import '../helpers/fake_http_adapter.dart';

const _notFound = (
  404,
  {
    'success': false,
    'error': {'code': 'RESOURCE_NOT_FOUND', 'message': 'x'},
  },
);

(ApiOnboardingRepository, FakeHttpAdapter) _repo(
  (int, Object?) Function(RequestOptions r) handler,
) {
  final http = FakeHttpAdapter(handler);
  final dio = Dio(BaseOptions(baseUrl: 'http://api.test/api/v1'))
    ..httpClientAdapter = http;
  return (ApiOnboardingRepository(ApiClient(dio)), http);
}

String _route(RequestOptions r) => '${r.method} ${r.path}';

void main() {
  group('isComplete (10.3.9)', () {
    test('no profile yet', () async {
      final (repo, http) = _repo((_) => _notFound);
      expect(await repo.isComplete(), isFalse);
      expect(http.requests.map(_route), ['GET /users/me']);
    });

    test('profile but no account: setup was left half-way', () async {
      final (repo, _) = _repo(
        (r) =>
            (200, {'success': true, 'data': r.path == '/accounts' ? [] : {}}),
      );
      expect(await repo.isComplete(), isFalse);
    });

    test('profile and an account', () async {
      final (repo, _) = _repo(
        (r) => (
          200,
          {
            'success': true,
            'data': r.path == '/accounts'
                ? [
                    {'accountId': 'a'},
                  ]
                : {},
          },
        ),
      );
      expect(await repo.isComplete(), isTrue);
    });
  });

  group('complete (10.3.6-10.3.8)', () {
    const draft = OnboardingDraft(
      currency: 'GHS',
      timezone: 'Africa/Lagos',
      accountName: ' MTN MoMo ',
      accountType: AccountType.mobileMoney,
      openingBalanceMinor: 125050,
    );

    test('profile, preferences, then the account with its balance', () async {
      final (repo, http) = _repo(
        (r) => (r.method == 'POST' ? 201 : 200, {'success': true, 'data': {}}),
      );
      await repo.complete(draft);
      expect(http.requests.map(_route), [
        'POST /users/me',
        'PATCH /preferences',
        'POST /accounts',
      ]);
      Object? body(int i) {
        final d = http.requests[i].data;
        return d is String ? jsonDecode(d) : d;
      }

      expect(body(1), {'defaultCurrency': 'GHS', 'timezone': 'Africa/Lagos'});
      expect(body(2), {
        'name': 'MTN MoMo',
        'accountType': 'MOBILE_MONEY',
        'currency': 'GHS',
        'openingBalance': '125050',
      });
    });

    test('an existing profile (retry) is fine', () async {
      final (repo, http) = _repo(
        (r) => r.path == '/users/me'
            ? (
                409,
                {
                  'success': false,
                  'error': {'code': 'DUPLICATE_OPERATION', 'message': 'exists'},
                },
              )
            : (200, {'success': true, 'data': {}}),
      );
      await repo.complete(draft);
      expect(http.requests, hasLength(3));
    });
  });
}
