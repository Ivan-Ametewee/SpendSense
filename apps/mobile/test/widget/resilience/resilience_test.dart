import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:spendsense/app/router/route_names.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/resilience/data/resilience_repository.dart';
import 'package:spendsense/features/resilience/domain/resilience.dart';
import 'package:spendsense/features/resilience/presentation/providers/resilience_providers.dart';

import 'package:spendsense/shared/widgets/state_views.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

Map<String, Object?> _d(String status, {num? value, String? reason}) => {
  'status': status,
  'value': value,
  'formula': 'Formula for $status.',
  'reason': reason,
};

Map<String, Object?> _json({
  Map<String, Object?>? obligations,
  Map<String, Object?>? fund,
  String? available = '40000',
}) => {
  'resilienceId': 'r1',
  'currency': 'GHS',
  'indicators': {},
  'details': {
    'upcomingObligationCoverage': obligations ?? _d('COVERED', value: 2),
    'emergencyFundCoverageMonths': fund ?? _d('CALCULATED', value: 1.5),
    'incomeReliability': _d('MODERATE', value: 35),
    'debtPressure': _d('LOW', value: 10),
    'cashFlowStability': _d('NEEDS_ATTENTION', value: 3),
  },
  'availableLiquidFunds': available,
  'safetyBuffer': '0',
  'recommendations': [
    {
      'indicator': 'emergencyFundCoverageMonths',
      'message': 'Put a little aside each week.',
    },
  ],
  'calculatedAt': '2027-01-01T10:00:00.000Z',
};

class _Fake implements ResilienceRepository {
  _Fake([Map<String, Object?>? json]) : json = json ?? _json();

  Map<String, Object?> json;
  AppFailure? failure;
  Completer<void>? hold;

  @override
  Future<Resilience> current() async {
    await hold?.future;
    final f = failure;
    failure = null;
    if (f != null) throw f;
    return Resilience.fromJson(json);
  }
}

Future<void> _open(
  WidgetTester tester,
  _Fake repo, {
  double textScale = 1,
  bool settle = true,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [resilienceRepositoryProvider.overrideWithValue(repo)],
    ),
  );
  await tester.pumpAndSettle();
  GoRouter.of(
    tester.element(find.byType(NavigationBar)),
  ).go(RoutePaths.resilience);
  settle ? await tester.pumpAndSettle() : await tester.pump();
}

Future<void> _see(WidgetTester tester, Finder f) => tester.scrollUntilVisible(
  f,
  200,
  scrollable: find.byType(Scrollable).first,
);

void main() {
  testWidgets('loading shows skeletons (16.2)', (tester) async {
    final repo = _Fake()..hold = Completer();
    await _open(tester, repo, settle: false);
    expect(find.byType(SkeletonBox), findsNWidgets(3));
    repo.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.byType(SkeletonBox), findsNothing);
  });

  test('repository reads the indicators (12.4.8)', () async {
    final (api, http) = fakeApi((_) => (200, ok(_json())));
    final r = await ApiResilienceRepository(api).current();
    expect(http.requests.single.uri.path, endsWith('/resilience'));
    expect(r.emergencyFund!.value, 1.5);
    expect(r.availableFunds!.minor, 40000);
    expect(r.recommendations, ['Put a little aside each week.']);
  });

  testWidgets('indicators in plain words (12.4.4-12.4.7)', (tester) async {
    await _open(tester, _Fake());
    expect(find.text('Covered'), findsOneWidget);
    expect(
      find.text('GH₵400.00 left after bills in the next 30 days.'),
      findsOneWidget,
    );
    expect(find.text('1.5 months'), findsOneWidget);
    await _see(tester, find.text('Partly uncertain'));
    expect(find.textContaining('35% of income expected'), findsOneWidget);
    await _see(tester, find.text('Light'));
    await _see(tester, find.text('Dips below your safety buffer'));
    await _see(tester, find.textContaining('Put a little aside each week.'));
  });

  testWidgets('each indicator shows how it is worked out', (tester) async {
    await _open(tester, _Fake());
    await tester.tap(find.text('How this is worked out').first);
    await tester.pumpAndSettle();
    expect(find.text('Formula for COVERED.'), findsOneWidget);
  });

  testWidgets('bills larger than the money now, and unavailable indicators', (
    tester,
  ) async {
    await _open(
      tester,
      _Fake(
        _json(
          obligations: _d('NOT_COVERED', value: 0.5),
          available: '-25000',
          fund: _d(
            'UNAVAILABLE',
            reason: 'No savings account has been added yet.',
          ),
        ),
      ),
    );
    expect(find.text('Not covered yet'), findsOneWidget);
    expect(
      find.text(
        'Bills in the next 30 days are GH₵250.00 more than you have now.',
      ),
      findsOneWidget,
    );
    expect(find.text('Not enough information'), findsOneWidget);
    expect(find.text('No savings account has been added yet.'), findsOneWidget);
  });

  testWidgets('errors offer a retry', (tester) async {
    final repo = _Fake()..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Covered'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, _Fake(), textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
