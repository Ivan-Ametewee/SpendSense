import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/app.dart';
import 'package:spendsense/app/providers/app_providers.dart';

void main() {
  test('appNameProvider exposes the app name', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    expect(container.read(appNameProvider), 'SpendSense');
  });

  testWidgets('a widget reads and displays provider state', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [appNameProvider.overrideWithValue('Test name')],
        child: const SpendSenseApp(),
      ),
    );
    expect(find.widgetWithText(AppBar, 'Test name'), findsOneWidget);
  });
}
