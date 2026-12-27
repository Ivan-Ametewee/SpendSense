import 'route_names.dart';

/// Routes a signed-out user may open.
const publicRoutes = {
  RoutePaths.welcome,
  RoutePaths.signIn,
  RoutePaths.register,
};

/// Task 10.2.9: signed-out users only see the auth screens; signed-in
/// users skip them. Returns where to go instead, or null to stay.
String? authRedirect({required bool signedIn, required String location}) {
  final isPublic = publicRoutes.contains(location);
  if (!signedIn && !isPublic) return RoutePaths.welcome;
  if (signedIn && isPublic) return RoutePaths.home;
  return null;
}
