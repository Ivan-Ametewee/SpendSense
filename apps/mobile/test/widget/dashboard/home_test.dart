import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/accounts/presentation/providers/account_providers.dart';
import 'package:spendsense/features/categories/presentation/providers/category_providers.dart';
import 'package:spendsense/features/commitments/presentation/providers/commitment_providers.dart';
import 'package:spendsense/features/dashboard/data/dashboard_repository.dart';
import 'package:spendsense/features/dashboard/domain/financial_overview.dart';
import 'package:spendsense/features/dashboard/presentation/providers/dashboard_providers.dart';
import 'package:spendsense/features/transactions/presentation/providers/transaction_providers.dart';
import 'package:spendsense/shared/models/money.dart';
import 'package:spendsense/shared/widgets/state_views.dart';

import '../../helpers/fake_account_repository.dart';
import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/fake_category_repository.dart';
import '../../helpers/fake_commitment_repository.dart';
import '../../helpers/fake_transaction_repository.dart';
import '../../helpers/test_app.dart';

FinancialOverview _overview({int available = 105050}) => FinancialOverview(
  inAccounts: const Money(225050, 'GHS'),
  savings: const Money(0, 'GHS'),
  available: Money(available, 'GHS'),
  upcomingBills: const Money(120000, 'GHS'),
  billsUntil: DateTime(2027, 1, 26),
  incomeThisMonth: const Money(300000, 'GHS'),
  spentThisMonth: const Money(74950, 'GHS'),
);

class _FakeDashboard implements DashboardRepository {
  _FakeDashboard([FinancialOverview? o]) : value = o ?? _overview();

  FinancialOverview value;
  AppFailure? failure;
  Completer<void>? hold;
  int calls = 0;

  @override
  Future<FinancialOverview> overview() async {
    calls++;
    await hold?.future;
    final f = failure;
    if (f != null) {
      failure = null;
      throw f;
    }
    return value;
  }
}

Future<void> _open(
  WidgetTester tester,
  _FakeDashboard dashboard, {
  FakeTransactionRepository? transactions,
  FakeCommitmentRepository? bills,
  double textScale = 1,
  bool settle = true,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [
        dashboardRepositoryProvider.overrideWithValue(dashboard),
        transactionRepositoryProvider.overrideWithValue(
          transactions ??
              FakeTransactionRepository([
                testTransaction(description: 'Trotro'),
              ]),
        ),
        commitmentRepositoryProvider.overrideWithValue(
          bills ?? FakeCommitmentRepository(),
        ),
        categoryRepositoryProvider.overrideWithValue(FakeCategoryRepository()),
        accountRepositoryProvider.overrideWithValue(
          FakeAccountRepository([testAccount()]),
        ),
      ],
    ),
  );
  if (settle) await tester.pumpAndSettle();
}

void main() {
  test('reads the overview', () async {
    final (api, _) = fakeApi(
      (_) => (
        200,
        ok({
          'currency': 'GHS',
          'totalLiquidAssets': '225050',
          'totalSavings': '50000',
          'totalLiabilities': '0',
          'moneyOwedToYou': '0',
          'netWorth': '275050',
          'upcomingObligations': '120000',
          'availableFunds': '105050',
          'safetyBuffer': '0',
          'incomeThisMonth': '300000',
          'expensesThisMonth': '74950',
          'otherCurrencies': [],
          'range': null,
          'obligationsUntil': '2027-01-26',
          'basis': 'RECORDED',
          'asOf': '2026-12-27T10:00:00.000Z',
          'dataFreshness': 'CURRENT',
        }),
      ),
    );
    final o = await ApiDashboardRepository(api).overview();
    expect(o.available.minor, 105050);
    expect(o.savings.minor, 50000);
    expect(o.billsUntil, DateTime(2027, 1, 26));
  });

  testWidgets('shows the server figures (12.1.2-12.1.6)', (tester) async {
    await _open(tester, _FakeDashboard());
    expect(find.text('Available to spend'), findsOneWidget);
    expect(find.text('GH₵1,050.50'), findsOneWidget);
    expect(find.text('After bills due by 26 Jan 2027'), findsOneWidget);
    expect(find.text('GH₵2,250.50'), findsOneWidget);
    expect(find.text('\u2212GH₵1,200.00'), findsOneWidget);
    expect(find.text('+GH₵3,000.00'), findsOneWidget);
    expect(find.text('\u2212GH₵749.50'), findsOneWidget);
    expect(find.text('Savings'), findsNothing); // zero: not shown
    await tester.scrollUntilVisible(
      find.text('Trotro'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Rent'), findsOneWidget);
  });

  testWidgets('a negative figure is shown as such', (tester) async {
    await _open(tester, _FakeDashboard(_overview(available: -25000)));
    expect(find.text('\u2212GH₵250.00'), findsOneWidget);
    expect(find.byIcon(Icons.warning_amber_rounded), findsWidgets);
  });

  testWidgets('loading shows the layout skeleton (12.1.9)', (tester) async {
    final d = _FakeDashboard()..hold = Completer();
    await _open(tester, d, settle: false);
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.byType(SkeletonBox), findsWidgets);
    d.hold!.complete();
    await tester.pumpAndSettle();
    expect(find.text('Available to spend'), findsOneWidget);
  });

  testWidgets('error shows a retry (12.1.10)', (tester) async {
    final d = _FakeDashboard()..failure = const AppFailure(FailureKind.network);
    await _open(tester, d);
    expect(find.textContaining("You're offline"), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Available to spend'), findsOneWidget);
  });

  testWidgets('empty bills and transactions say what to do', (tester) async {
    await _open(
      tester,
      _FakeDashboard(),
      transactions: FakeTransactionRepository([]),
      bills: FakeCommitmentRepository(commitments: [], bills: []),
    );
    await tester.scrollUntilVisible(
      find.textContaining('Nothing recorded yet'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.textContaining('No bills due'), findsOneWidget);
  });

  testWidgets('recording a transaction refreshes the figures', (tester) async {
    final d = _FakeDashboard();
    await _open(tester, d);
    expect(d.calls, 1);
    await tester.tap(find.text('Record'));
    await tester.pumpAndSettle();
    final amount = find.descendant(
      of: find
          .ancestor(of: find.text('Amount'), matching: find.byType(Column))
          .first,
      matching: find.byType(TextFormField),
    );
    await tester.enterText(amount, '10');
    await tester.tap(find.widgetWithText(FilledButton, 'Record expense'));
    await tester.pumpAndSettle();
    expect(d.calls, 2);
  });

  testWidgets('survives 2x text', (tester) async {
    await _open(tester, _FakeDashboard(), textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
