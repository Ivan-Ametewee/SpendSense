import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/app/theme/app_theme.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

Widget _host(Widget child, {double scale = 1}) => MaterialApp(
  theme: AppTheme.light(),
  home: MediaQuery(
    data: MediaQueryData(textScaler: TextScaler.linear(scale)),
    child: Scaffold(body: child),
  ),
);

Widget _view(AsyncValue<List<int>> value, {VoidCallback? onRetry}) =>
    AsyncStateView<List<int>>(
      value: value,
      isEmpty: (d) => d.isEmpty,
      empty: const EmptyState(
        icon: Icons.account_balance_wallet_outlined,
        message: 'No accounts yet.',
        actionLabel: 'Add account',
      ),
      onRetry: onRetry,
      data: (d) => Text('${d.length} items'),
    );

void main() {
  testWidgets('loading shows skeletons', (tester) async {
    await tester.pumpWidget(_host(_view(const AsyncLoading())));
    expect(find.byType(SkeletonList), findsOneWidget);
    expect(find.bySemanticsLabel('Loading'), findsOneWidget);
  });

  testWidgets('empty shows the message and one primary action', (tester) async {
    await tester.pumpWidget(_host(_view(const AsyncData([]))));
    expect(find.text('No accounts yet.'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Add account'), findsOneWidget);
  });

  testWidgets('data renders the builder', (tester) async {
    await tester.pumpWidget(_host(_view(const AsyncData([1, 2]))));
    expect(find.text('2 items'), findsOneWidget);
  });

  testWidgets('errors are plain language with retry', (tester) async {
    var retried = 0;
    await tester.pumpWidget(
      _host(
        _view(
          AsyncError(StateError('socket exploded'), StackTrace.empty),
          onRetry: () => retried++,
        ),
      ),
    );
    expect(find.textContaining('socket'), findsNothing);
    expect(
      find.text(AppFailure.defaultMessage(FailureKind.unknown)),
      findsOneWidget,
    );
    await tester.tap(find.text('Try again'));
    expect(retried, 1);
  });

  testWidgets('offline errors show the offline icon and copy', (tester) async {
    await tester.pumpWidget(
      _host(
        _view(
          const AsyncError(AppFailure(FailureKind.network), StackTrace.empty),
        ),
      ),
    );
    expect(find.byIcon(Icons.cloud_off_outlined), findsOneWidget);
    expect(find.textContaining("You're offline"), findsOneWidget);
  });

  testWidgets('states survive 2x text', (tester) async {
    await tester.pumpWidget(
      _host(
        _view(
          const AsyncError(AppFailure(FailureKind.server), StackTrace.empty),
          onRetry: () {},
        ),
        scale: 2,
      ),
    );
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(_host(_view(const AsyncData([])), scale: 2));
    expect(tester.takeException(), isNull);
  });
}
