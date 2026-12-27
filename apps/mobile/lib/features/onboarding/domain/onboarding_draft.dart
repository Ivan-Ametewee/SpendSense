import '../../../core/constants/app_constants.dart';
import '../../../shared/enums/account_type.dart';

/// Answers collected during onboarding, sent together at the end.
class OnboardingDraft {
  const OnboardingDraft({
    this.currency = AppConstants.defaultCurrency,
    this.timezone = AppConstants.defaultTimezone,
    this.accountName = '',
    this.accountType = AccountType.mobileMoney,
    this.openingBalanceMinor = 0,
  });

  final String currency;
  final String timezone;
  final String accountName;
  final AccountType accountType;

  /// What is in the account now, in minor units.
  final int openingBalanceMinor;

  OnboardingDraft copyWith({
    String? currency,
    String? timezone,
    String? accountName,
    AccountType? accountType,
    int? openingBalanceMinor,
  }) => OnboardingDraft(
    currency: currency ?? this.currency,
    timezone: timezone ?? this.timezone,
    accountName: accountName ?? this.accountName,
    accountType: accountType ?? this.accountType,
    openingBalanceMinor: openingBalanceMinor ?? this.openingBalanceMinor,
  );
}

/// Timezones offered during onboarding (IANA names the backend accepts).
const onboardingTimezones = <(String, String)>[
  ('Africa/Accra', 'Ghana'),
  ('Africa/Lagos', 'Nigeria'),
  ('Africa/Abidjan', "Côte d'Ivoire"),
  ('Africa/Lome', 'Togo'),
  ('Africa/Nairobi', 'Kenya'),
  ('Africa/Johannesburg', 'South Africa'),
  ('Europe/London', 'United Kingdom'),
  ('America/New_York', 'United States (Eastern)'),
  ('America/Toronto', 'Canada (Eastern)'),
  ('Asia/Dubai', 'United Arab Emirates'),
];
