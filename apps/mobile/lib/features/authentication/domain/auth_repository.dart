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
  /// Whether a session exists now (restored at startup, Task 10.2.7).
  bool get isSignedIn;

  /// The signed-in user's id, or null.
  String? get userId;

  /// Emits whenever the user signs in or out (incl. an expired session).
  Stream<bool> get signedInChanges;

  Future<void> signIn({required String email, required String password});

  Future<SignUpOutcome> signUp({
    required String email,
    required String password,
  });

  Future<void> signOut();
}
