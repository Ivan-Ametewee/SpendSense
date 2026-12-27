import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/session/app_session.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';
import 'package:spendsense/features/onboarding/data/onboarding_repository.dart';
import 'package:spendsense/features/onboarding/domain/onboarding_draft.dart';

import '../helpers/fake_auth_repository.dart';
import '../helpers/fake_onboarding_repository.dart';

class _SlowOnboarding implements OnboardingRepository {
  final pending = Completer<bool>();

  @override
  Future<bool> isComplete() => pending.future;

  @override
  Future<void> complete(OnboardingDraft draft) async {}
}

void main() {
  test('signed in: checking, then onboarding or ready', () async {
    final auth = FakeAuthRepository(signedIn: true);
    final onboarding = FakeOnboardingRepository(done: false);
    final session = AppSession(AuthStatus(auth), onboarding);
    expect(session.stage, SessionStage.checking);
    await pumpEventQueue();
    expect(session.stage, SessionStage.onboarding);
    session.onboarded();
    expect(session.stage, SessionStage.ready);
  });

  test('signing in later triggers the check; signing out resets', () async {
    final auth = FakeAuthRepository();
    final session = AppSession(AuthStatus(auth), FakeOnboardingRepository());
    expect(session.stage, SessionStage.signedOut);
    auth.setSignedIn(true);
    await pumpEventQueue();
    expect(session.stage, SessionStage.ready);
    auth.setSignedIn(false);
    await pumpEventQueue();
    expect(session.stage, SessionStage.signedOut);
  });

  test('a failed check is unavailable until retried', () async {
    final onboarding = FakeOnboardingRepository()
      ..checkFailure = const AppFailure(FailureKind.network);
    final session = AppSession(
      AuthStatus(FakeAuthRepository(signedIn: true)),
      onboarding,
    );
    await pumpEventQueue();
    expect(session.stage, SessionStage.unavailable);
    expect(session.failure?.kind, FailureKind.network);
    onboarding.checkFailure = null;
    await session.check();
    expect(session.stage, SessionStage.ready);
    expect(session.failure, isNull);
  });

  test('a check that finishes after sign-out is ignored', () async {
    final auth = FakeAuthRepository(signedIn: true);
    final slow = _SlowOnboarding();
    final session = AppSession(AuthStatus(auth), slow);
    auth.setSignedIn(false);
    await pumpEventQueue();
    slow.pending.complete(true);
    await pumpEventQueue();
    expect(session.stage, SessionStage.signedOut);
  });
}
