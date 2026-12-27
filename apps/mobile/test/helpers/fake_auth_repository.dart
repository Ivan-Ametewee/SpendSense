import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/domain/auth_repository.dart';

/// Records auth calls; fails with [failure] when set.
class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository({this.outcome = SignUpOutcome.signedIn});

  SignUpOutcome outcome;
  AppFailure? failure;
  final calls = <String>[];

  @override
  Future<void> signIn({required String email, required String password}) async {
    calls.add('signIn $email');
    if (failure != null) throw failure!;
  }

  @override
  Future<SignUpOutcome> signUp({
    required String email,
    required String password,
  }) async {
    calls.add('signUp $email');
    if (failure != null) throw failure!;
    return outcome;
  }

  @override
  Future<void> signOut() async => calls.add('signOut');
}
