import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:spendsense/app/router/route_names.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/income/presentation/providers/income_providers.dart';
import 'package:spendsense/features/scenarios/data/scenario_repository.dart';
import 'package:spendsense/features/scenarios/domain/scenario.dart';
import 'package:spendsense/features/scenarios/presentation/pages/what_if_page.dart';
import 'package:spendsense/features/scenarios/presentation/providers/scenario_providers.dart';
import 'package:spendsense/shared/models/money.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_expected_income_repository.dart';
import '../../helpers/test_app.dart';

Map<String, Object?> _resultJson({
  String baseline = '50000',
  String scenario = '-10000',
  String? baselineRisk,
  String? scenarioRisk = '2027-01-20',
}) => {
  'resultId': 'r1',
  'scenarioId': 's1',
  'currency': 'GHS',
  'horizonDays': 30,
  'baselineMinimumBalance': baseline,
  'scenarioMinimumBalance': scenario,
  'difference': '${int.parse(scenario) - int.parse(baseline)}',
  'safetyBufferBreached': scenarioRisk != null,
  'baselineRiskDate': baselineRisk,
  'scenarioRiskDate': scenarioRisk,
  'assumptions': ['Spends GH₵600.00 on 5 Jan 2027.'],
  'points': [
    for (var i = 0; i < 5; i++)
      {
        'date': '2027-01-0${i + 1}',
        'baselineBalance': '${100000 - i * 1000}',
        'scenarioBalance': '${100000 - i * 20000}',
      },
  ],
};

class _FakeScenarios implements ScenarioRepository {
  final simulated = <List<WhatIf>>[];
  final store = <SavedScenario>[];
  AppFailure? failure;
  Completer<void>? hold;
  Map<String, Object?> result = _resultJson();

  @override
  Future<ScenarioResult> simulate(List<WhatIf> events) async {
    simulated.add(events);
    await hold?.future;
    final f = failure;
    failure = null;
    if (f != null) throw f;
    return ScenarioResult.fromJson(result);
  }

  @override
  Future<SavedScenario> save(String name, List<WhatIf> events) async {
    final s = SavedScenario(
      id: 's${store.length + 1}',
      name: name,
      events: events,
    );
    store.add(s);
    return s;
  }

  @override
  Future<List<SavedScenario>> saved() async => [...store];

  @override
  Future<ScenarioResult> recalculate(String id) async =>
      ScenarioResult.fromJson(result);

  @override
  Future<void> delete(String id) async => store.removeWhere((s) => s.id == id);
}

Future<void> _open(
  WidgetTester tester,
  _FakeScenarios repo, {
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        scenarioRepositoryProvider.overrideWithValue(repo),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
        expectedIncomeRepositoryProvider.overrideWithValue(
          FakeExpectedIncomeRepository([testIncome()]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  GoRouter.of(tester.element(find.byType(NavigationBar))).go(RoutePaths.whatIf);
  await tester.pumpAndSettle();
  expect(find.byType(WhatIfPage), findsOneWidget);
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _addSpend(WidgetTester tester, {String amount = '600'}) async {
  await tester.tap(find.text('Add a change'));
  await tester.pumpAndSettle();
  await tester.enterText(_field('What is it? (optional)'), 'New phone');
  await tester.scrollUntilVisible(
    find.text('Amount'),
    100,
    scrollable: find
        .descendant(
          of: find.byType(BottomSheet),
          matching: find.byType(Scrollable),
        )
        .first,
  );
  await tester.enterText(_field('Amount'), amount);
  await tester.ensureVisible(find.text('Add change'));
  await tester.tap(find.text('Add change'));
  await tester.pumpAndSettle();
}

void main() {
  group('WhatIf json (12.3.1)', () {
    test('expense, income and delay serialise as scenario events', () {
      final d = DateTime(2027, 1, 5);
      expect(
        WhatIfExpense(const Money(60000, 'GHS'), d, label: 'Phone').toJson(),
        {
          'type': 'ONE_TIME_EXPENSE',
          'amount': '60000',
          'currency': 'GHS',
          'eventDate': '2027-01-05',
          'parameters': {'label': 'Phone'},
        },
      );
      expect(
        WhatIfIncome(const Money(1, 'GHS'), d).toJson()['type'],
        'ONE_TIME_INCOME',
      );
      expect(const WhatIfDelay(expectedIncomeId: 'e1', days: 7).toJson(), {
        'type': 'INCOME_DELAY',
        'delayDays': 7,
        'parameters': {'expectedIncomeId': 'e1'},
      });
    });

    test('saved scenarios read their events back', () {
      final s = SavedScenario.fromJson({
        'scenarioId': 's1',
        'name': 'Phone',
        'events': [
          WhatIfExpense(
            const Money(60000, 'GHS'),
            DateTime(2027, 1, 5),
            label: 'Phone',
          ).toJson(),
          const WhatIfDelay(
            expectedIncomeId: 'e1',
            days: 7,
            label: 'Salary',
          ).toJson(),
          {'type': 'SAVINGS_ADJUSTMENT'},
        ],
      });
      expect(s.events.map((e) => e.title), [
        'Phone',
        'Salary arrives 7 days late',
      ]);
    });
  });

  test('repository simulates with a 30-day horizon (12.3.8)', () async {
    final (api, http) = fakeApi((_) => (201, ok(_resultJson())));
    final r = await ApiScenarioRepository(api).simulate([
      WhatIfExpense(const Money(60000, 'GHS'), DateTime(2027, 1, 5)),
    ]);
    expect(r.difference.minor, -60000);
    expect(r.points, hasLength(5));
    expect(http.requests.single.uri.path, endsWith('/scenarios/simulate'));
    expect((sentBody(http.requests.single)! as Map)['horizonDays'], 30);
  });

  testWidgets(
    'add a spend, see the effect and the shortfall (12.3.5, 12.3.9-10)',
    (tester) async {
      final repo = _FakeScenarios();
      await _open(tester, repo);
      expect(find.text('See the effect'), findsNothing);
      await _addSpend(tester);
      expect(find.text('New phone'), findsOneWidget);
      expect(find.text('What if'), findsOneWidget);
      await tester.tap(find.text('See the effect'));
      await tester.pumpAndSettle();
      expect(repo.simulated.single.single, isA<WhatIfExpense>());
      expect(
        find.text('Your lowest balance would be GH₵600.00 lower.'),
        findsOneWidget,
      );
      expect(
        find.text(
          'You may run short around 20 Jan 2027, which you otherwise wouldn\u2019t.',
        ),
        findsOneWidget,
      );
      await tester.scrollUntilVisible(
        find.textContaining('Spends GH₵600.00'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
    },
  );

  testWidgets('a late salary uses the expected income (12.3.7)', (
    tester,
  ) async {
    final repo = _FakeScenarios();
    await _open(tester, repo);
    await tester.tap(find.text('Add a change'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Paid late'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('14 days'));
    await tester.tap(find.text('Add change'));
    await tester.pumpAndSettle();
    expect(find.text('Salary arrives 14 days late'), findsOneWidget);
  });

  testWidgets('extra income can be added and removed (12.3.6)', (tester) async {
    await _open(tester, _FakeScenarios());
    await tester.tap(find.text('Add a change'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Get'));
    await tester.pumpAndSettle();
    await tester.enterText(_field('Amount'), '200');
    await tester.tap(find.text('Add change'));
    await tester.pumpAndSettle();
    expect(find.text('Extra income'), findsOneWidget);
    expect(find.text('+GH₵200.00'), findsOneWidget);
    await tester.tap(find.byTooltip('Remove Extra income'));
    await tester.pumpAndSettle();
    expect(find.text('Extra income'), findsNothing);
  });

  testWidgets('an amount is required', (tester) async {
    await _open(tester, _FakeScenarios());
    await tester.tap(find.text('Add a change'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add change'));
    await tester.pumpAndSettle();
    expect(find.text('Add change'), findsOneWidget);
  });

  testWidgets('working shows a spinner and locks the list (16.2.8)', (
    tester,
  ) async {
    final repo = _FakeScenarios()..hold = Completer();
    await _open(tester, repo);
    await _addSpend(tester);
    await tester.tap(find.text('See the effect'));
    await tester.pump();
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(
      tester
          .widget<OutlinedButton>(
            find.byWidgetPredicate((w) => w is OutlinedButton),
          )
          .onPressed,
      isNull,
    );
    repo.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(find.textContaining('lowest balance would be'), findsOneWidget);
  });

  testWidgets('errors offer a retry', (tester) async {
    final repo = _FakeScenarios()
      ..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await _addSpend(tester);
    await tester.tap(find.text('See the effect'));
    await tester.pumpAndSettle();
    expect(
      find.text(ErrorState.messageFor(const AppFailure(FailureKind.server))),
      findsOneWidget,
    );
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.textContaining('lowest balance would be'), findsOneWidget);
  });

  testWidgets('save, reopen and delete (12.3.11)', (tester) async {
    final repo = _FakeScenarios();
    await _open(tester, repo);
    await _addSpend(tester);
    await tester.tap(find.text('See the effect'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Save this what-if'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Save this what-if'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, 'Phone in Jan');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(repo.store.single.name, 'Phone in Jan');
    expect(find.text('What-if saved'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5)); // let the snackbar go
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Saved what-ifs'));
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(
        of: find.byType(BottomSheet),
        matching: find.text('Phone in Jan'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.widgetWithText(AppBar, 'Phone in Jan'), findsOneWidget);
    expect(find.text('Save this what-if'), findsNothing);

    await tester.tap(find.byTooltip('Saved what-ifs'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Delete Phone in Jan'));
    await tester.pumpAndSettle();
    expect(repo.store, isEmpty);
    expect(find.text('Nothing saved yet.'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, _FakeScenarios(), textScale: 2);
    await _addSpend(tester);
    await tester.scrollUntilVisible(
      find.text('See the effect').hitTestable(),
      100,
      scrollable: find
          .descendant(
            of: find.byType(ListView),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await tester.tap(find.text('See the effect'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
