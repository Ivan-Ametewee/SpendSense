import 'package:supabase_flutter/supabase_flutter.dart';

import '../../../core/errors/app_failure.dart';
import '../../../core/security/access_token_source.dart';
import '../domain/auth_repository.dart';

/// Supabase Auth email + password (Tasks 10.2.5, 10.2.6, 10.2.8).
class SupabaseAuthRepository implements AuthRepository {
  SupabaseAuthRepository(this._auth);

  final GoTrueClient _auth;

  @override
  bool get isSignedIn => _auth.currentSession != null;

  @override
  String? get userId => _auth.currentSession?.user.id;

  @override
  Stream<bool> get signedInChanges =>
      _auth.onAuthStateChange.map((s) => s.session != null).distinct();

  @override
  Future<void> signIn({required String email, required String password}) =>
      _guard(() => _auth.signInWithPassword(email: email, password: password));

  @override
  Future<SignUpOutcome> signUp({
    required String email,
    required String password,
  }) => _guard(() async {
    final res = await _auth.signUp(email: email, password: password);
    return res.session == null
        ? SignUpOutcome.confirmEmail
        : SignUpOutcome.signedIn;
  });

  /// Task 10.2.8: ends the session on this device. Signed out locally
  /// even if the server can't be reached.
  @override
  Future<void> signOut() async {
    try {
      await _auth.signOut();
    } on AuthException {
      // The local session is cleared regardless.
    }
  }

  static Future<T> _guard<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on AuthException catch (e) {
      throw failureFromAuth(e);
    }
  }
}

/// Plain-language failures for Supabase Auth errors.
AppFailure failureFromAuth(AuthException e) {
  if (e is AuthRetryableFetchException) {
    return const AppFailure(FailureKind.network);
  }
  final status = int.tryParse(e.statusCode ?? '');
  return switch (e.code) {
    'invalid_credentials' => const AppFailure(
      FailureKind.validation,
      message: "That email and password don't match.",
    ),
    'email_not_confirmed' => const AppFailure(
      FailureKind.business,
      message:
          'Confirm your email first. Open the link we sent when you registered.',
    ),
    'user_already_exists' || 'email_exists' => const AppFailure(
      FailureKind.conflict,
      message: 'An account with this email already exists. Try signing in.',
    ),
    'weak_password' => const AppFailure(
      FailureKind.validation,
      message: 'Choose a stronger password: longer, with a mix of characters.',
    ),
    'email_address_invalid' => const AppFailure(
      FailureKind.validation,
      message: 'Enter a valid email address.',
    ),
    'signup_disabled' => const AppFailure(
      FailureKind.unavailable,
      message: "New accounts can't be created right now.",
    ),
    'over_request_rate_limit' ||
    'over_email_send_rate_limit' => const AppFailure(FailureKind.rateLimited),
    _ => AppFailure.fromApi(statusCode: status),
  };
}

/// The API bearer token from the Supabase session (Task 10.1.7).
class SupabaseTokenSource implements AccessTokenSource {
  SupabaseTokenSource(this._auth);

  final GoTrueClient _auth;

  @override
  Future<String?> accessToken() async {
    final session = _auth.currentSession;
    if (session == null) return null;
    return session.isExpired ? refresh() : session.accessToken;
  }

  @override
  Future<String?> refresh() async {
    if (_auth.currentSession == null) return null;
    try {
      return (await _auth.refreshSession()).session?.accessToken;
    } on AuthException {
      return null;
    }
  }

  @override
  Future<void> sessionExpired() async {
    try {
      await _auth.signOut();
    } on AuthException {
      // Signed out locally either way.
    }
  }
}
