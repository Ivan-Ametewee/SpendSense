import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/providers/app_providers.dart';
import '../../helpers/test_app.dart';

void main() {
  test('appNameProvider exposes the app name', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    expect(container.read(appNameProvider), 'SpendSense');
  });

  testWidgets('a widget reads and displays provider state', (tester) async {
    await tester.pumpWidget(
      testApp(overrides: [appNameProvider.overrideWithValue('Test name')]),
    );
    await tester.pumpAndSettle();
    expect(find.text('Test name'), findsOneWidget);
  });
}
