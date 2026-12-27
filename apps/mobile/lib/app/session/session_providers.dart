import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/network_providers.dart';
import '../../features/authentication/presentation/providers/auth_providers.dart';
import '../../features/onboarding/data/onboarding_repository.dart';
import 'app_session.dart';

final onboardingRepositoryProvider = Provider<OnboardingRepository>(
  (ref) => ApiOnboardingRepository(ref.watch(apiClientProvider)),
);

final appSessionProvider = Provider<AppSession>((ref) {
  final session = AppSession(
    ref.watch(authStatusProvider),
    ref.watch(onboardingRepositoryProvider),
  );
  ref.onDispose(session.dispose);
  return session;
});
