import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/forecasting/data/forecast_repository.dart';
import 'package:spendsense/features/forecasting/domain/forecast.dart';
import 'package:spendsense/features/forecasting/presentation/providers/forecast_providers.dart';
import 'package:spendsense/features/forecasting/presentation/widgets/forecast_chart.dart';
import 'package:spendsense/shared/models/money.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

Map<String, Object?> _forecastJson({
  String id = 'f1',
  bool risk = false,
  String lowest = '50000',
  String? riskDate,
  String buffer = '0',
  DateTime? at,
  bool points = true,
}) => {
  'forecastId': id,
  'snapshotId': 's1',
  'version': 1,
  'engineVersion': '1',
  'status': 'COMPLETED',
  'currency': 'GHS',
  'horizonDays': 30,
  'startingBalance': '120000',
  'lowestProjectedBalance': lowest,
  'shortfallRisk': risk,
  'riskDate': riskDate,
  'assumptions': {
    'includeExpectedIncome': true,
    'includePlannedExpenses': true,
    'minimumIncomeConfidence': 'HIGH',
    'excludedIncomeIds': [],
    'incomeDelayDays': 0,
    'safetyBuffer': buffer,
    'shortfallRule': 'BELOW_SAFETY_BUFFER',
  },
  'calculatedAt': (at ?? DateTime.now()).toUtc().toIso8601String(),
  if (points) 'granularity': 'DAILY',
  if (points)
    'points': [
      for (var i = 0; i < 31; i++)
        {
          'date': '2027-01-${(i % 28 + 1).toString().padLeft(2, '0')}',
          'projectedBalance': '${120000 - i * 2000}',
          'projectedInflow': i == 10 ? '30000' : '0',
          'estimatedInflow': i == 10 ? '10000' : '0',
          'projectedOutflow': i == 5 ? '60000' : '0',
        },
    ],
};

class _FakeForecasts implements ForecastRepository {
  _FakeForecasts({
    this.stored,
    Forecast? generated,
    this.allowanceStatus = 'VALID',
  }) : generated = generated ?? Forecast.fromJson(_forecastJson(id: 'new'));

  Forecast? stored;
  Forecast generated;
  String allowanceStatus;
  AppFailure? failure;
  Completer<void>? hold;
  final calls = <String>[];

  void _fail() {
    final f = failure;
    if (f != null) {
      failure = null;
      throw f;
    }
  }

  @override
  Future<Forecast?> latest({int horizonDays = 30}) async {
    calls.add('latest');
    await hold?.future;
    _fail();
    return stored;
  }

  @override
  Future<Forecast> generate({int horizonDays = 30}) async {
    calls.add('generate');
    _fail();
    return stored = generated;
  }

  @override
  Future<List<Forecast>> history({int limit = 10}) async => [
    ?stored,
    Forecast.fromJson(
      _forecastJson(
        id: 'old',
        risk: true,
        lowest: '-5000',
        riskDate: '2027-01-12',
        points: false,
      ),
    ),
  ];

  @override
  Future<Allowance> allowance() async => Allowance(
    status: allowanceStatus,
    amount: allowanceStatus == 'VALID' ? const Money(2500, 'GHS') : null,
    nextCriticalDate: allowanceStatus == 'VALID' ? DateTime(2027, 1, 5) : null,
  );
}

Future<void> _open(
  WidgetTester tester,
  _FakeForecasts repo, {
  double textScale = 1,
  bool settle = true,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        forecastRepositoryProvider.overrideWithValue(repo),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Plan'));
  settle ? await tester.pumpAndSettle() : await tester.pump();
}

Future<void> _scrollTo(WidgetTester tester, Finder f) => tester
    .scrollUntilVisible(f, 200, scrollable: find.byType(Scrollable).first);

void main() {
  testWidgets('loading shows the layout skeleton (16.2.7)', (tester) async {
    final repo = _FakeForecasts(stored: Forecast.fromJson(_forecastJson()))
      ..hold = Completer();
    await _open(tester, repo, settle: false);
    expect(find.byType(SkeletonBox), findsWidgets);
    expect(find.byType(ForecastChart), findsNothing);
    repo.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.byType(SkeletonBox), findsNothing);
    expect(find.byType(ForecastChart), findsOneWidget);
  });

  test('repository: latest is null before any forecast', () async {
    final (api, http) = fakeApi(
      (r) => r.method == 'GET'
          ? (
              404,
              {
                'success': false,
                'error': {'code': 'RESOURCE_NOT_FOUND', 'message': 'x'},
              },
            )
          : (201, ok(_forecastJson())),
    );
    final repo = ApiForecastRepository(api);
    expect(await repo.latest(), isNull);
    final f = await repo.generate();
    expect(f.points, hasLength(31));
    expect(f.points[10].confirmedInflow.minor, 20000);
    expect(sentBody(http.requests.last), {
      'horizonDays': 30,
      'granularity': 'DAILY',
    });
  });

  testWidgets('a recent stored forecast is reused, not recalculated', (
    tester,
  ) async {
    final repo = _FakeForecasts(stored: Forecast.fromJson(_forecastJson()));
    await _open(tester, repo);
    expect(repo.calls, ['latest']);
    expect(find.text('On track'), findsOneWidget);
    expect(
      find.text('No shortfall expected in the next 30 days.'),
      findsOneWidget,
    );
    expect(find.byType(ForecastChart), findsOneWidget);
    expect(find.text('Projected'), findsWidgets);
  });

  testWidgets('none yet, or an old one: calculates a fresh one (12.2.8)', (
    tester,
  ) async {
    final old = Forecast.fromJson(
      _forecastJson(at: DateTime.now().subtract(const Duration(hours: 3))),
    );
    final repo = _FakeForecasts(stored: old);
    await _open(tester, repo);
    expect(repo.calls, ['latest', 'generate']);
  });

  testWidgets('a shortfall reads calmly with the date (12.2.6)', (
    tester,
  ) async {
    final repo = _FakeForecasts(
      generated: Forecast.fromJson(
        _forecastJson(risk: true, lowest: '-25000', riskDate: '2027-01-24'),
      ),
    );
    await _open(tester, repo);
    expect(find.text('Needs attention'), findsOneWidget);
    expect(
      find.text('You may run short by GH₵250.00 around 24 Jan 2027.'),
      findsOneWidget,
    );
  });

  testWidgets('below the safety buffer is worded as such', (tester) async {
    final repo = _FakeForecasts(
      generated: Forecast.fromJson(
        _forecastJson(
          risk: true,
          lowest: '4000',
          riskDate: '2027-01-24',
          buffer: '10000',
        ),
      ),
    );
    await _open(tester, repo);
    expect(
      find.text(
        'Your balance may dip below your GH₵100.00 safety buffer around 24 Jan 2027.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('allowance, flows, assumptions and history (12.2.7, 12.2.9-11)', (
    tester,
  ) async {
    await _open(tester, _FakeForecasts());
    await _scrollTo(tester, find.text('a day'));
    expect(find.text('GH₵25.00'), findsOneWidget);
    expect(find.text('Guideline'), findsOneWidget);
    await _scrollTo(tester, find.text('Income you expect'));
    expect(find.text('+GH₵200.00'), findsOneWidget); // confirmed part
    expect(find.text('+GH₵100.00'), findsOneWidget); // expected part
    expect(find.text('Expected'), findsOneWidget);
    expect(find.text('\u2212GH₵600.00'), findsOneWidget);
    await _scrollTo(
      tester,
      find.textContaining('Counts only expected income marked Certain.'),
    );
    await _scrollTo(tester, find.text('Earlier forecasts'));
    await tester.tap(find.text('Earlier forecasts'));
    await tester.pumpAndSettle();
    expect(find.textContaining('short around 12 Jan 2027'), findsOneWidget);
  });

  testWidgets('nothing spare is said plainly', (tester) async {
    await _open(
      tester,
      _FakeForecasts(allowanceStatus: 'NO_DISCRETIONARY_FUNDS'),
    );
    await _scrollTo(tester, find.textContaining('Nothing is spare'));
  });

  testWidgets('no accounts: explains instead of guessing (12.2.12)', (
    tester,
  ) async {
    final repo = _FakeForecasts(allowanceStatus: 'INSUFFICIENT_DATA');
    await _open(tester, repo);
    expect(
      find.textContaining('Add a cash, bank or Mobile Money account'),
      findsOneWidget,
    );
    expect(find.byType(ForecastChart), findsNothing);
  });

  testWidgets('recalculate and error retry', (tester) async {
    final repo = _FakeForecasts()
      ..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('On track'), findsOneWidget);
    repo.calls.clear();
    await _scrollTo(tester, find.text('Recalculate'));
    await tester.tap(find.text('Recalculate'));
    await tester.pumpAndSettle();
    expect(repo.calls, ['generate']);
  });

  testWidgets('plan tools open their screens', (tester) async {
    await _open(tester, _FakeForecasts());
    await _scrollTo(tester, find.text('Try a what-if'));
    await tester.tap(find.text('Try a what-if'));
    await tester.pumpAndSettle();
    expect(find.text('Add a change'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, _FakeForecasts(), textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
