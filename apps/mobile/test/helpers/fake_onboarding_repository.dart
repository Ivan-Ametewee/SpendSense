import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/onboarding/data/onboarding_repository.dart';
import 'package:spendsense/features/onboarding/domain/onboarding_draft.dart';

class FakeOnboardingRepository implements OnboardingRepository {
  FakeOnboardingRepository({this.done = true});

  bool done;
  AppFailure? checkFailure;
  AppFailure? completeFailure;
  final completed = <OnboardingDraft>[];
  int checks = 0;

  @override
  Future<bool> isComplete() async {
    checks++;
    if (checkFailure != null) throw checkFailure!;
    return done;
  }

  @override
  Future<void> complete(OnboardingDraft draft) async {
    if (completeFailure != null) throw completeFailure!;
    completed.add(draft);
    done = true;
  }
}
