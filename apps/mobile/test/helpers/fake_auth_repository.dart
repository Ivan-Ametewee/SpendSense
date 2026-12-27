import 'dart:async';

import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/domain/auth_repository.dart';

/// Records auth calls; fails with [failure] when set.
class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository({
    this.outcome = SignUpOutcome.signedIn,
    bool signedIn = false,
  }) : _signedIn = signedIn;

  SignUpOutcome outcome;
  AppFailure? failure;
  final calls = <String>[];
  bool _signedIn;
  final _changes = StreamController<bool>.broadcast();

  @override
  bool get isSignedIn => _signedIn;

  /// The id reported while signed in.
  String currentUser = 'user-1';

  @override
  String? get userId => _signedIn ? currentUser : null;

  @override
  Stream<bool> get signedInChanges => _changes.stream;

  /// Simulates Supabase signing the user in or out (e.g. on expiry).
  void setSignedIn(bool value) {
    _signedIn = value;
    _changes.add(value);
  }

  @override
  Future<void> signIn({required String email, required String password}) async {
    calls.add('signIn $email');
    if (failure != null) throw failure!;
    setSignedIn(true);
  }

  @override
  Future<SignUpOutcome> signUp({
    required String email,
    required String password,
  }) async {
    calls.add('signUp $email');
    if (failure != null) throw failure!;
    if (outcome == SignUpOutcome.signedIn) setSignedIn(true);
    return outcome;
  }

  @override
  Future<void> signOut() async {
    calls.add('signOut');
    setSignedIn(false);
  }
}
