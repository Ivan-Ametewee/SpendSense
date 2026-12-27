import '../session/app_session.dart';
import 'route_names.dart';

/// Routes a signed-out user may open.
const publicRoutes = {
  RoutePaths.welcome,
  RoutePaths.signIn,
  RoutePaths.register,
};

bool _isOnboarding(String location) =>
    location == RoutePaths.onboarding ||
    location.startsWith('${RoutePaths.onboarding}/');

/// Tasks 10.2.9 and 10.3.9: signed-out users only see the auth screens;
/// signed-in users finish onboarding before the main app, and skip it
/// once done. Returns where to go instead, or null to stay.
String? sessionRedirect({
  required SessionStage stage,
  required String location,
}) {
  final target = switch (stage) {
    SessionStage.signedOut =>
      publicRoutes.contains(location) ? null : RoutePaths.welcome,
    SessionStage.checking || SessionStage.unavailable => RoutePaths.starting,
    SessionStage.onboarding =>
      _isOnboarding(location) ? null : RoutePaths.onboarding,
    SessionStage.ready =>
      publicRoutes.contains(location) ||
              _isOnboarding(location) ||
              location == RoutePaths.starting
          ? RoutePaths.home
          : null,
  };
  return target == location ? null : target;
}
