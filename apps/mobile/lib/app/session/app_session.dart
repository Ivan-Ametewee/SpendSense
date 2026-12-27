import 'package:flutter/foundation.dart';

import '../../core/errors/app_failure.dart';
import '../../features/authentication/presentation/providers/auth_providers.dart';
import '../../features/onboarding/data/onboarding_repository.dart';

/// Where the user is in the app's lifecycle.
enum SessionStage {
  signedOut,

  /// Signed in; checking whether onboarding is done.
  checking,

  /// Signed in but setup isn't finished (Task 10.3.9).
  onboarding,
  ready,

  /// The check failed (e.g. offline at launch); see [AppSession.failure].
  unavailable,
}

/// Combines the auth state with onboarding completion for the router.
class AppSession extends ChangeNotifier {
  AppSession(this._auth, this._onboarding) {
    _auth.addListener(_sync);
    _sync();
  }

  final AuthStatus _auth;
  final OnboardingRepository _onboarding;
  SessionStage _stage = SessionStage.signedOut;
  AppFailure? _failure;
  int _generation = 0;

  SessionStage get stage => _stage;
  AppFailure? get failure => _failure;

  void _sync() {
    if (_auth.isSignedIn) {
      check();
    } else {
      _generation++;
      _set(SessionStage.signedOut);
    }
  }

  /// (Re)checks onboarding; ignored if the user signs out meanwhile.
  Future<void> check() async {
    final generation = ++_generation;
    _set(SessionStage.checking);
    try {
      final done = await _onboarding.isComplete();
      if (generation != _generation) return;
      _set(done ? SessionStage.ready : SessionStage.onboarding);
    } on AppFailure catch (f) {
      if (generation != _generation) return;
      _failure = f;
      _set(SessionStage.unavailable);
    }
  }

  /// Onboarding just finished.
  void onboarded() {
    _generation++;
    _set(SessionStage.ready);
  }

  void _set(SessionStage stage) {
    if (stage != SessionStage.unavailable) _failure = null;
    if (_stage == stage && stage != SessionStage.unavailable) return;
    _stage = stage;
    notifyListeners();
  }

  @override
  void dispose() {
    _auth.removeListener(_sync);
    super.dispose();
  }
}
