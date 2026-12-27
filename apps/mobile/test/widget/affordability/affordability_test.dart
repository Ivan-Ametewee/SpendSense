import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:spendsense/app/router/route_names.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/affordability/data/affordability_repository.dart';
import 'package:spendsense/features/affordability/domain/affordability.dart';
import 'package:spendsense/shared/models/money.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

Map<String, Object?> _json({
  String status = 'COMFORTABLE',
  List<Map<String, Object?>> uncovered = const [],
  List<String> explanations = const [
    'You would still have GH₵400.00 after bills.',
  ],
}) => {
  'assessmentId': 'a1',
  'status': status,
  'currency': 'GHS',
  'purchaseAmount': '60000',
  'description': 'Phone',
  'purchaseDate': '2027-01-05',
  'horizonDays': 30,
  'currentAvailableFunds': '100000',
  'projectedPostPurchaseBalance': '40000',
  'lowestProjectedBalance': '30000',
  'lowestBalanceDate': '2027-01-20',
  'safetyBuffer': '0',
  'safetyBufferBreached': false,
  'nextCriticalObligation': {
    'name': 'Rent',
    'amount': '50000',
    'dueDate': '2027-01-25',
  },
  'uncoveredObligations': uncovered,
  'explanations': explanations,
  'assumptions': {},
  'snapshotId': null,
  'calculatedAt': '2027-01-01T10:00:00.000Z',
};

class _Fake implements AffordabilityRepository {
  final asked = <(Money, DateTime?, String?)>[];
  Map<String, Object?> json = _json();
  AppFailure? failure;
  Completer<void>? hold;

  @override
  Future<AffordabilityAssessment> assess(
    Money amount, {
    DateTime? date,
    String? description,
  }) async {
    asked.add((amount, date, description));
    await hold?.future;
    final f = failure;
    failure = null;
    if (f != null) throw f;
    return AffordabilityAssessment.fromJson(json);
  }
}

Finder _field(String label) => find.descendant(
  of: find.ancestor(of: find.text(label), matching: find.byType(Column)).first,
  matching: find.byType(TextFormField),
);

Future<void> _open(
  WidgetTester tester,
  _Fake repo, {
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        affordabilityRepositoryProvider.overrideWithValue(repo),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
      ],
    ),
  );
  await tester.pumpAndSettle();
  GoRouter.of(
    tester.element(find.byType(NavigationBar)),
  ).go(RoutePaths.affordability);
  await tester.pumpAndSettle();
}

Future<void> _check(
  WidgetTester tester,
  String price, {
  bool settle = true,
}) async {
  await tester.enterText(_field('Price'), price);
  await tester.scrollUntilVisible(
    find.widgetWithText(FilledButton, 'Check').hitTestable(),
    100,
    scrollable: find
        .descendant(
          of: find.byType(ListView),
          matching: find.byType(Scrollable),
        )
        .first,
  );
  await tester.tap(find.widgetWithText(FilledButton, 'Check'));
  settle ? await tester.pumpAndSettle() : await tester.pump();
}

void main() {
  test('repository sends minor units and the date (12.4.2)', () async {
    final (api, http) = fakeApi((_) => (201, ok(_json())));
    final a = await ApiAffordabilityRepository(api).assess(
      const Money(60000, 'GHS'),
      date: DateTime(2027, 1, 5),
      description: 'Phone',
    );
    expect(a.status, AffordabilityStatus.comfortable);
    expect(a.nextObligation!.name, 'Rent');
    expect(sentBody(http.requests.single), {
      'purchaseAmount': '60000',
      'currency': 'GHS',
      'purchaseDate': '2027-01-05',
      'description': 'Phone',
    });
  });

  testWidgets('comfortable: verdict, reasons and figures (12.4.1, 12.4.3)', (
    tester,
  ) async {
    final repo = _Fake();
    await _open(tester, repo);
    await tester.enterText(_field('What is it? (optional)'), ' Phone ');
    await _check(tester, '600');
    expect(repo.asked.single.$1, const Money(60000, 'GHS'));
    expect(repo.asked.single.$3, 'Phone');
    expect(find.text('Comfortable'), findsOneWidget);
    expect(
      find.text('You would still have GH₵400.00 after bills.'),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.textContaining('Next bill: Rent'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Right after buying'), findsOneWidget);
  });

  testWidgets('not recommended lists what would be left short', (tester) async {
    final repo = _Fake()
      ..json = _json(
        status: 'NOT_RECOMMENDED',
        uncovered: [
          {
            'name': 'Rent',
            'amount': '50000',
            'dueDate': '2027-01-25',
            'type': 'COMMITMENT',
            'sourceId': 'c1',
          },
        ],
      );
    await _open(tester, repo);
    await _check(tester, '900');
    expect(find.text('Not recommended'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Would be left short'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.textContaining('Rent: GH₵500.00'), findsOneWidget);
  });

  testWidgets('need more information hides the figures', (tester) async {
    final repo = _Fake()
      ..json = _json(
        status: 'INSUFFICIENT_INFORMATION',
        explanations: ['Add an account first.'],
      );
    await _open(tester, repo);
    await _check(tester, '10');
    expect(find.text('Need more information'), findsOneWidget);
    expect(find.text('Right after buying'), findsNothing);
  });

  testWidgets('a price is required; errors offer a retry', (tester) async {
    final repo = _Fake()..failure = const AppFailure(FailureKind.server);
    await _open(tester, repo);
    await tester.tap(find.widgetWithText(FilledButton, 'Check'));
    await tester.pumpAndSettle();
    expect(repo.asked, isEmpty);
    await _check(tester, '50');
    expect(
      find.text(ErrorState.messageFor(const AppFailure(FailureKind.server))),
      findsOneWidget,
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Comfortable'), findsOneWidget);
  });

  testWidgets('checking shows a spinner and locks the form (16.2)', (
    tester,
  ) async {
    final repo = _Fake()..hold = Completer();
    await _open(tester, repo);
    await _check(tester, '600', settle: false);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(tester.widget<TextFormField>(_field('Price')).enabled, isFalse);
    repo.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.text('Comfortable'), findsOneWidget);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, _Fake(), textScale: 2);
    await _check(tester, '600');
    expect(tester.takeException(), isNull);
  });
}
