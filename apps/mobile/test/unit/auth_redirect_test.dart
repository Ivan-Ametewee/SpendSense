import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/router/auth_redirect.dart';
import 'package:spendsense/app/router/route_names.dart';
import 'package:spendsense/app/session/app_session.dart';

String? go(SessionStage s, String at) =>
    sessionRedirect(stage: s, location: at);

void main() {
  test('signed out: only auth screens', () {
    expect(go(SessionStage.signedOut, RoutePaths.home), RoutePaths.welcome);
    expect(
      go(SessionStage.signedOut, RoutePaths.onboarding),
      RoutePaths.welcome,
    );
    for (final p in publicRoutes) {
      expect(go(SessionStage.signedOut, p), isNull);
    }
  });

  test('checking or unavailable: the starting screen', () {
    expect(go(SessionStage.checking, RoutePaths.home), RoutePaths.starting);
    expect(
      go(SessionStage.unavailable, RoutePaths.signIn),
      RoutePaths.starting,
    );
    expect(go(SessionStage.checking, RoutePaths.starting), isNull);
  });

  test('onboarding: only the setup screens', () {
    expect(go(SessionStage.onboarding, RoutePaths.home), RoutePaths.onboarding);
    expect(
      go(SessionStage.onboarding, RoutePaths.welcome),
      RoutePaths.onboarding,
    );
    expect(go(SessionStage.onboarding, RoutePaths.onboardingBalance), isNull);
    expect(go(SessionStage.onboarding, '/onboardingx'), RoutePaths.onboarding);
  });

  test('ready: auth, starting and setup screens are skipped', () {
    expect(go(SessionStage.ready, RoutePaths.home), isNull);
    for (final p in [
      ...publicRoutes,
      RoutePaths.starting,
      RoutePaths.onboardingCurrency,
    ]) {
      expect(go(SessionStage.ready, p), RoutePaths.home);
    }
  });
}
