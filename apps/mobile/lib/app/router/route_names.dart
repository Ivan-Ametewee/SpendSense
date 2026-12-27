/// Route paths used throughout the app.
abstract final class RoutePaths {
  static const welcome = '/welcome';
  static const signIn = '/sign-in';
  static const register = '/register';

  /// Shown while checking the session, or if that check failed.
  static const starting = '/starting';

  static const onboarding = '/onboarding';
  static const onboardingCurrency = '/onboarding/currency';
  static const onboardingTimezone = '/onboarding/timezone';
  static const onboardingAccount = '/onboarding/account';
  static const onboardingBalance = '/onboarding/balance';

  static const home = '/';
  static const transactions = '/transactions';
  static const recordTransaction = '/transactions/new';
  static String newCategory({bool income = false}) =>
      '/transactions/categories/new${income ? '?kind=income' : ''}';
  static String transaction(String id) => '/transactions/$id';
  static String correctTransaction(String id) => '/transactions/$id/correct';
  static const plan = '/plan';
  static const whatIf = '/plan/what-if';
  static const affordability = '/plan/afford';
  static const resilience = '/plan/resilience';
  static const coach = '/coach';
  static const newChat = '/coach/new';
  static String chat(String id) => '/coach/$id';
  static const more = '/more';
  static const expectedIncome = '/more/income';
  static const newExpectedIncome = '/more/income/new';
  static const bills = '/more/bills';
  static const newCommitment = '/more/bills/new';
  static const savingsGoals = '/more/savings';
  static const newSavingsGoal = '/more/savings/new';
  static const debts = '/more/debts';
  static const newDebt = '/more/debts/new';
  static const accounts = '/more/accounts';
  static const newAccount = '/more/accounts/new';
  static String account(String id) => '/more/accounts/$id';
  static String editAccount(String id) => '/more/accounts/$id/edit';
}
