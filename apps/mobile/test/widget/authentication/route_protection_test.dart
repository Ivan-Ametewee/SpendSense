import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:spendsense/app/router/route_names.dart';
import 'package:spendsense/features/authentication/presentation/pages/welcome_page.dart';
import 'package:spendsense/features/dashboard/presentation/pages/home_page.dart';

import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

void main() {
  testWidgets('signed out: the app opens on welcome, home is blocked', (
    tester,
  ) async {
    await tester.pumpWidget(testApp());
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);
    GoRouter.of(tester.element(find.byType(WelcomePage))).go(RoutePaths.home);
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);
  });

  testWidgets('a restored session opens straight on home (10.2.7)', (
    tester,
  ) async {
    await tester.pumpWidget(testApp(auth: FakeAuthRepository(signedIn: true)));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
    GoRouter.of(tester.element(find.byType(HomePage))).go(RoutePaths.signIn);
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('sign out returns to welcome (10.2.8)', (tester) async {
    final auth = FakeAuthRepository(signedIn: true);
    await tester.pumpWidget(testApp(auth: auth));
    await tester.pumpAndSettle();
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(auth.calls, ['signOut']);
    expect(find.byType(WelcomePage), findsOneWidget);
  });

  testWidgets('an expired session returns to welcome', (tester) async {
    final auth = FakeAuthRepository(signedIn: true);
    await tester.pumpWidget(testApp(auth: auth));
    await tester.pumpAndSettle();
    auth.setSignedIn(false);
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsOneWidget);
  });
}
