import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../data/forecast_repository.dart';
import '../../domain/forecast.dart';

final forecastRepositoryProvider = Provider<ForecastRepository>(
  (ref) => ApiForecastRepository(ref.watch(apiClientProvider)),
);

/// How old a stored forecast may be before opening the screen
/// recalculates it. Each calculation is stored, so not on every visit.
const forecastMaxAge = Duration(hours: 1);

/// Task 12.2.3: the forecast on screen. Uses the latest stored one if
/// recent; otherwise calculates afresh. [ForecastNotifier.recalculate]
/// always calculates.
class ForecastNotifier extends AsyncNotifier<Forecast> {
  ForecastRepository get _repo => ref.read(forecastRepositoryProvider);

  @override
  Future<Forecast> build() async {
    ref.watch(currentUserIdProvider);
    final repo = ref.watch(forecastRepositoryProvider);
    final latest = await repo.latest();
    final at = latest?.calculatedAt;
    if (latest != null &&
        at != null &&
        DateTime.now().difference(at) < forecastMaxAge) {
      return latest;
    }
    return repo.generate();
  }

  Future<void> recalculate() async {
    state = const AsyncLoading<Forecast>();
    state = await AsyncValue.guard(_repo.generate);
    ref
      ..invalidate(forecastHistoryProvider)
      ..invalidate(allowanceProvider);
  }
}

final forecastProvider =
    AsyncNotifierProvider.autoDispose<ForecastNotifier, Forecast>(
      ForecastNotifier.new,
    );

final allowanceProvider = FutureProvider.autoDispose<Allowance>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(forecastRepositoryProvider).allowance();
});

final forecastHistoryProvider = FutureProvider.autoDispose<List<Forecast>>((
  ref,
) {
  ref.watch(currentUserIdProvider);
  return ref.watch(forecastRepositoryProvider).history();
});
