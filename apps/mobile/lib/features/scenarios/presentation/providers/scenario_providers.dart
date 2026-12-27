import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../data/scenario_repository.dart';
import '../../domain/scenario.dart';

final scenarioRepositoryProvider = Provider<ScenarioRepository>(
  (ref) => ApiScenarioRepository(ref.watch(apiClientProvider)),
);

/// Task 12.3.3: the what-ifs being put together, and their result.
class WhatIfState {
  const WhatIfState({this.events = const [], this.result, this.savedAs});

  final List<WhatIf> events;

  /// The latest calculation; cleared when the events change.
  final AsyncValue<ScenarioResult>? result;

  /// The saved scenario these events came from or were saved as.
  final SavedScenario? savedAs;
}

class WhatIfNotifier extends Notifier<WhatIfState> {
  ScenarioRepository get _repo => ref.read(scenarioRepositoryProvider);

  @override
  WhatIfState build() {
    ref.watch(currentUserIdProvider);
    return const WhatIfState();
  }

  void add(WhatIf e) => state = WhatIfState(events: [...state.events, e]);

  void remove(WhatIf e) =>
      state = WhatIfState(events: [...state.events]..remove(e));

  void clear() => state = const WhatIfState();

  Future<void> simulate() async {
    final events = state.events;
    state = WhatIfState(
      events: events,
      result: const AsyncLoading(),
      savedAs: state.savedAs,
    );
    final r = await AsyncValue.guard(() => _repo.simulate(events));
    state = WhatIfState(events: events, result: r, savedAs: state.savedAs);
  }

  /// Opens a saved scenario, recalculated against today's records.
  Future<void> open(SavedScenario s) async {
    state = WhatIfState(
      events: s.events,
      result: const AsyncLoading(),
      savedAs: s,
    );
    final r = await AsyncValue.guard(() => _repo.recalculate(s.id));
    state = WhatIfState(events: s.events, result: r, savedAs: s);
  }

  Future<void> save(String name) async {
    final s = await _repo.save(name, state.events);
    state = WhatIfState(events: state.events, result: state.result, savedAs: s);
    ref.invalidate(savedScenariosProvider);
  }

  Future<void> delete(SavedScenario s) async {
    await _repo.delete(s.id);
    if (state.savedAs?.id == s.id) state = const WhatIfState();
    ref.invalidate(savedScenariosProvider);
  }
}

final whatIfProvider =
    NotifierProvider.autoDispose<WhatIfNotifier, WhatIfState>(
      WhatIfNotifier.new,
    );

final savedScenariosProvider = FutureProvider.autoDispose<List<SavedScenario>>((
  ref,
) {
  ref.watch(currentUserIdProvider);
  return ref.watch(scenarioRepositoryProvider).saved();
});
