/// What happened after registering.
enum SignUpOutcome {
  /// Signed in straight away.
  signedIn,

  /// The account needs its email confirmed before signing in.
  confirmEmail,
}

/// Supabase Auth behind an interface (Tasks 10.2.5-10.2.8). Every method
/// throws an AppFailure with plain-language copy on failure.
abstract interface class AuthRepository {
  Future<void> signIn({required String email, required String password});

  Future<SignUpOutcome> signUp({
    required String email,
    required String password,
  });

  Future<void> signOut();
}
