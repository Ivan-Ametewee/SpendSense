/// Where the API's bearer token comes from. Supabase Auth implements it
/// (Task 10.2.5); the token is never stored by the network layer.
abstract interface class AccessTokenSource {
  /// The current access token, or null when signed out.
  Future<String?> accessToken();

  /// Gets a fresh token after the API rejected the current one; null if
  /// the session can't be renewed.
  Future<String?> refresh();

  /// The session could not be renewed: sign the user out.
  Future<void> sessionExpired();
}

/// No session: requests go out without a token.
class SignedOutTokenSource implements AccessTokenSource {
  const SignedOutTokenSource();

  @override
  Future<String?> accessToken() async => null;

  @override
  Future<String?> refresh() async => null;

  @override
  Future<void> sessionExpired() async {}
}
