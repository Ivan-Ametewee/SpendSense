import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../shared/enums/account_type.dart';
import '../../domain/onboarding_draft.dart';

/// The in-progress onboarding answers (ephemeral until completed).
class OnboardingDraftNotifier extends Notifier<OnboardingDraft> {
  @override
  OnboardingDraft build() => const OnboardingDraft();

  void setCurrency(String code) => state = state.copyWith(currency: code);

  void setTimezone(String tz) => state = state.copyWith(timezone: tz);

  void setAccount({required String name, required AccountType type}) =>
      state = state.copyWith(accountName: name, accountType: type);

  void setOpeningBalance(int minor) =>
      state = state.copyWith(openingBalanceMinor: minor);
}

final onboardingDraftProvider =
    NotifierProvider<OnboardingDraftNotifier, OnboardingDraft>(
      OnboardingDraftNotifier.new,
    );
