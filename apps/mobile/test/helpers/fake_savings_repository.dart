import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/savings/data/savings_repository.dart';
import 'package:spendsense/features/savings/domain/savings_goal.dart';
import 'package:spendsense/shared/models/money.dart';

SavingsGoal testGoal({
  String id = 'g1',
  String name = 'School fees',
  int target = 200000,
  int saved = 50000,
  DateTime? targetDate,
}) {
  final percent = saved * 100 ~/ target;
  return SavingsGoal(
    id: id,
    name: name,
    target: Money(target, 'GHS'),
    saved: Money(saved, 'GHS'),
    remaining: Money(saved >= target ? 0 : target - saved, 'GHS'),
    percent: percent > 100 ? 100 : percent,
    achieved: saved >= target,
    isActive: true,
    targetDate: targetDate,
  );
}

class FakeSavingsRepository implements SavingsRepository {
  FakeSavingsRepository([List<SavingsGoal>? goals])
    : goals = goals ?? [testGoal()];

  final List<SavingsGoal> goals;
  AppFailure? failure;
  final calls = <String>[];

  void _fail() {
    final f = failure;
    if (f != null) {
      failure = null;
      throw f;
    }
  }

  @override
  Future<List<SavingsGoal>> list() async {
    _fail();
    return List.of(goals);
  }

  @override
  Future<SavingsGoal> create({
    required String name,
    required int targetMinor,
    required String currency,
    DateTime? targetDate,
  }) async {
    calls.add(
      'create $name $targetMinor ${targetDate == null ? '-' : 'dated'}',
    );
    _fail();
    final g = testGoal(
      id: 'g${goals.length + 1}',
      name: name.trim(),
      target: targetMinor,
      saved: 0,
      targetDate: targetDate,
    );
    goals.add(g);
    return g;
  }

  @override
  Future<void> contribute(
    String goalId, {
    required int amountMinor,
    required String currency,
    required String fromAccountId,
    required String toAccountId,
    DateTime? at,
    required String key,
  }) async {
    calls.add(
      'contribute $goalId $amountMinor $fromAccountId->$toAccountId key=$key',
    );
    _fail();
    final i = goals.indexWhere((g) => g.id == goalId);
    final g = goals[i];
    goals[i] = testGoal(
      id: g.id,
      name: g.name,
      target: g.target.minor,
      saved: g.saved.minor + amountMinor,
      targetDate: g.targetDate,
    );
  }
}
