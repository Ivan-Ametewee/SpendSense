import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/accounts/presentation/pages/account_details_page.dart';
import '../../features/accounts/presentation/pages/account_form_page.dart';
import '../../features/accounts/presentation/pages/accounts_page.dart';
import '../../features/authentication/presentation/pages/register_page.dart';
import '../../features/authentication/presentation/pages/sign_in_page.dart';
import '../../features/authentication/presentation/pages/welcome_page.dart';
import '../../features/dashboard/presentation/pages/home_page.dart';
import '../../features/categories/domain/category.dart';
import '../../features/categories/presentation/pages/new_category_page.dart';
import '../../features/commitments/presentation/pages/bills_page.dart';
import '../../features/commitments/presentation/pages/new_commitment_page.dart';
import '../../features/debts/presentation/pages/debts_page.dart';
import '../../features/debts/presentation/pages/new_debt_page.dart';
import '../../features/coach/presentation/pages/chat_page.dart';
import '../../features/coach/presentation/pages/conversations_page.dart';
import '../../features/forecasting/presentation/pages/forecast_page.dart';
import '../../features/affordability/presentation/pages/affordability_page.dart';
import '../../features/resilience/presentation/pages/resilience_page.dart';
import '../../features/scenarios/presentation/pages/what_if_page.dart';
import '../../features/income/presentation/pages/expected_income_page.dart';
import '../../features/income/presentation/pages/new_expected_income_page.dart';
import '../../features/onboarding/presentation/pages/account_setup_page.dart';
import '../../features/onboarding/presentation/pages/currency_page.dart';
import '../../features/onboarding/presentation/pages/onboarding_intro_page.dart';
import '../../features/onboarding/presentation/pages/opening_balance_page.dart';
import '../../features/onboarding/presentation/pages/timezone_page.dart';
import '../../features/savings/presentation/pages/new_savings_goal_page.dart';
import '../../features/savings/presentation/pages/savings_goals_page.dart';
import '../../features/settings/presentation/pages/more_page.dart';
import '../../features/transactions/presentation/pages/record_transaction_page.dart';
import '../../features/transactions/presentation/pages/transaction_details_page.dart';
import '../../features/transactions/presentation/pages/transactions_page.dart';
import '../session/session_providers.dart';
import '../shell/main_shell.dart';
import '../session/starting_page.dart';
import 'auth_redirect.dart';
import 'route_names.dart';

GoRoute _page(String path, Widget Function() page) =>
    GoRoute(path: path, builder: (context, state) => page());

/// Application router, guarded by the session (Tasks 10.2.9, 10.3.9).
final appRouterProvider = Provider<GoRouter>((ref) {
  final session = ref.watch(appSessionProvider);
  final router = GoRouter(
    initialLocation: RoutePaths.home,
    refreshListenable: session,
    redirect: (context, state) =>
        sessionRedirect(stage: session.stage, location: state.matchedLocation),
    routes: [
      _page(RoutePaths.welcome, () => const WelcomePage()),
      _page(RoutePaths.signIn, () => const SignInPage()),
      _page(RoutePaths.register, () => const RegisterPage()),
      _page(RoutePaths.starting, () => const StartingPage()),
      _page(RoutePaths.onboarding, () => const OnboardingIntroPage()),
      _page(RoutePaths.onboardingCurrency, () => const CurrencyPage()),
      _page(RoutePaths.onboardingTimezone, () => const TimezonePage()),
      _page(RoutePaths.onboardingAccount, () => const AccountSetupPage()),
      _page(RoutePaths.onboardingBalance, () => const OpeningBalancePage()),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => MainShell(shell: shell),
        branches: [
          StatefulShellBranch(
            routes: [_page(RoutePaths.home, () => const HomePage())],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: RoutePaths.transactions,
                builder: (context, state) => const TransactionsPage(),
                routes: [
                  GoRoute(
                    path: 'new',
                    builder: (context, state) => RecordTransactionPage(
                      kind: EntryKind.values.firstWhere(
                        (k) => k.name == state.uri.queryParameters['kind'],
                        orElse: () => EntryKind.expense,
                      ),
                    ),
                  ),
                  GoRoute(
                    path: 'categories/new',
                    builder: (context, state) => NewCategoryPage(
                      kind: state.uri.queryParameters['kind'] == 'income'
                          ? CategoryKind.income
                          : CategoryKind.expense,
                    ),
                  ),
                  GoRoute(
                    path: ':id',
                    builder: (context, state) => TransactionDetailsPage(
                      transactionId: state.pathParameters['id']!,
                    ),
                    routes: [
                      GoRoute(
                        path: 'correct',
                        builder: (context, state) => RecordTransactionPage(
                          correctingId: state.pathParameters['id'],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: RoutePaths.plan,
                builder: (context, state) => const ForecastPage(),
                routes: [
                  GoRoute(
                    path: 'what-if',
                    builder: (context, state) => const WhatIfPage(),
                  ),
                  GoRoute(
                    path: 'afford',
                    builder: (context, state) => const AffordabilityPage(),
                  ),
                  GoRoute(
                    path: 'resilience',
                    builder: (context, state) => const ResiliencePage(),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: RoutePaths.coach,
                builder: (context, state) => const ConversationsPage(),
                routes: [
                  GoRoute(
                    path: 'new',
                    builder: (context, state) => const ChatPage(),
                  ),
                  GoRoute(
                    path: ':conversationId',
                    builder: (context, state) => ChatPage(
                      conversationId: state.pathParameters['conversationId'],
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: RoutePaths.more,
                builder: (context, state) => const MorePage(),
                routes: [
                  GoRoute(
                    path: 'debts',
                    builder: (context, state) => const DebtsPage(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) => const NewDebtPage(),
                      ),
                    ],
                  ),
                  GoRoute(
                    path: 'savings',
                    builder: (context, state) => const SavingsGoalsPage(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) => const NewSavingsGoalPage(),
                      ),
                    ],
                  ),
                  GoRoute(
                    path: 'bills',
                    builder: (context, state) => const BillsPage(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) => const NewCommitmentPage(),
                      ),
                    ],
                  ),
                  GoRoute(
                    path: 'income',
                    builder: (context, state) => const ExpectedIncomePage(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) =>
                            const NewExpectedIncomePage(),
                      ),
                    ],
                  ),
                  GoRoute(
                    path: 'accounts',
                    builder: (context, state) => const AccountsPage(),
                    routes: [
                      GoRoute(
                        path: 'new',
                        builder: (context, state) => const AccountFormPage(),
                      ),
                      GoRoute(
                        path: ':id',
                        builder: (context, state) => AccountDetailsPage(
                          accountId: state.pathParameters['id']!,
                        ),
                        routes: [
                          GoRoute(
                            path: 'edit',
                            builder: (context, state) => EditAccountPage(
                              accountId: state.pathParameters['id']!,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
