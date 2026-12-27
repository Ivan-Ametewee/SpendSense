import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/data/supabase_auth_repository.dart';
import 'package:spendsense/features/authentication/domain/auth_repository.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

Session _session(String token, {bool expired = false}) => Session(
  accessToken: token,
  tokenType: 'bearer',
  expiresIn: 3600,
  user: const User(
    id: 'u1',
    appMetadata: {},
    userMetadata: {},
    aud: 'authenticated',
    createdAt: '2026-12-27T00:00:00Z',
  ),
)..expiresAt = expired ? 1 : null;

/// Only what the repository uses; anything else fails loudly.
class _FakeAuth implements GoTrueClient {
  Session? session;
  AuthException? error;
  final calls = <String>[];
  AuthResponse signUpResponse = AuthResponse();

  @override
  Session? get currentSession => session;

  @override
  Future<AuthResponse> signInWithPassword({
    String? email,
    String? phone,
    required String password,
    String? captchaToken,
  }) async {
    calls.add('signIn $email');
    if (error != null) throw error!;
    session = _session('t1');
    return AuthResponse(session: session);
  }

  @override
  Future<AuthResponse> signUp({
    String? email,
    String? phone,
    required String password,
    String? emailRedirectTo,
    Map<String, dynamic>? data,
    String? captchaToken,
    OtpChannel channel = OtpChannel.sms,
  }) async {
    calls.add('signUp $email');
    if (error != null) throw error!;
    return signUpResponse;
  }

  @override
  Future<AuthResponse> refreshSession([String? refreshToken]) async {
    calls.add('refresh');
    if (error != null) throw error!;
    session = _session('t2');
    return AuthResponse(session: session);
  }

  @override
  Future<void> signOut({SignOutScope scope = SignOutScope.local}) async {
    calls.add('signOut');
    session = null;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError(invocation.memberName.toString());
}

void main() {
  group('failureFromAuth', () {
    AppFailure map(String? code, [String? status]) => failureFromAuth(
      AuthApiException('raw server text', code: code, statusCode: status),
    );

    test('maps Supabase codes to plain language', () {
      expect(
        map('invalid_credentials', '400').message,
        "That email and password don't match.",
      );
      expect(
        map('email_not_confirmed', '400').message,
        startsWith('Confirm your email first'),
      );
      expect(map('user_already_exists', '422').kind, FailureKind.conflict);
      expect(map('weak_password', '422').kind, FailureKind.validation);
      expect(
        map('over_request_rate_limit', '429').kind,
        FailureKind.rateLimited,
      );
      expect(map(null, '500').kind, FailureKind.server);
      expect(map('something_new', '400').message, isNot(contains('raw')));
    });

    test('a dropped connection is offline', () {
      expect(
        failureFromAuth(AuthRetryableFetchException(message: 'x')).kind,
        FailureKind.network,
      );
    });
  });

  group('SupabaseAuthRepository', () {
    test('signs in and maps errors', () async {
      final auth = _FakeAuth();
      final repo = SupabaseAuthRepository(auth);
      await repo.signIn(email: 'a@example.com', password: 'pw');
      expect(auth.calls, ['signIn a@example.com']);

      auth.error = AuthApiException(
        'bad',
        code: 'invalid_credentials',
        statusCode: '400',
      );
      await expectLater(
        repo.signIn(email: 'a@example.com', password: 'nope'),
        throwsA(
          isA<AppFailure>().having(
            (f) => f.kind,
            'kind',
            FailureKind.validation,
          ),
        ),
      );
    });

    test('sign-up without a session means confirm the email', () async {
      final auth = _FakeAuth();
      final repo = SupabaseAuthRepository(auth);
      expect(
        await repo.signUp(email: 'k@example.com', password: 'long-enough'),
        SignUpOutcome.confirmEmail,
      );
      auth.signUpResponse = AuthResponse(session: _session('t1'));
      expect(
        await repo.signUp(email: 'k@example.com', password: 'long-enough'),
        SignUpOutcome.signedIn,
      );
    });
  });

  group('SupabaseTokenSource', () {
    test('uses the session token, renewing an expired one', () async {
      final auth = _FakeAuth();
      final tokens = SupabaseTokenSource(auth);
      expect(await tokens.accessToken(), isNull);
      auth.session = _session('t1');
      expect(await tokens.accessToken(), 't1');
      auth.session = _session('old', expired: true);
      expect(await tokens.accessToken(), 't2');
      expect(auth.calls, ['refresh']);
    });

    test('failed renewal returns null; expiry signs out', () async {
      final auth = _FakeAuth()..session = _session('t1');
      final tokens = SupabaseTokenSource(auth);
      auth.error = AuthApiException('gone', code: 'refresh_token_not_found');
      expect(await tokens.refresh(), isNull);
      await tokens.sessionExpired();
      expect(auth.session, isNull);
    });
  });
}
