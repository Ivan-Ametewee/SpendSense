import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/auth_repository.dart';

/// Overridden at startup with the Supabase implementation (Task 10.2.5).
final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => throw UnimplementedError('AuthRepository is not configured.'),
);

/// Signed-in state the router listens to (Task 10.2.9).
class AuthStatus extends ChangeNotifier {
  AuthStatus(this._repo) {
    _signedIn = _repo.isSignedIn;
    _sub = _repo.signedInChanges.listen((signedIn) {
      if (signedIn == _signedIn) return;
      _signedIn = signedIn;
      notifyListeners();
    });
  }

  final AuthRepository _repo;
  late bool _signedIn;
  late final StreamSubscription<bool> _sub;

  bool get isSignedIn => _signedIn;

  @override
  void dispose() {
    _sub.cancel();
    super.dispose();
  }
}

final authStatusProvider = Provider<AuthStatus>((ref) {
  final status = AuthStatus(ref.watch(authRepositoryProvider));
  ref.onDispose(status.dispose);
  return status;
});
