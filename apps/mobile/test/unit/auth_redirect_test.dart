import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/router/auth_redirect.dart';
import 'package:spendsense/app/router/route_names.dart';

void main() {
  test('signed out: only auth screens', () {
    expect(
      authRedirect(signedIn: false, location: RoutePaths.home),
      RoutePaths.welcome,
    );
    expect(
      authRedirect(signedIn: false, location: '/anything'),
      RoutePaths.welcome,
    );
    for (final p in publicRoutes) {
      expect(authRedirect(signedIn: false, location: p), isNull);
    }
  });

  test('signed in: auth screens are skipped', () {
    expect(authRedirect(signedIn: true, location: RoutePaths.home), isNull);
    for (final p in publicRoutes) {
      expect(authRedirect(signedIn: true, location: p), RoutePaths.home);
    }
  });
}
