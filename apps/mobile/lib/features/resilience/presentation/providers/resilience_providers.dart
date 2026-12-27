import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../data/resilience_repository.dart';
import '../../domain/resilience.dart';

final resilienceRepositoryProvider = Provider<ResilienceRepository>(
  (ref) => ApiResilienceRepository(ref.watch(apiClientProvider)),
);

final resilienceProvider = FutureProvider.autoDispose<Resilience>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(resilienceRepositoryProvider).current();
});
