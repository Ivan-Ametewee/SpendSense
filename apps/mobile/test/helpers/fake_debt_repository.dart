import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/debts/data/debt_repository.dart';
import 'package:spendsense/features/debts/domain/debt.dart';
import 'package:spendsense/shared/models/money.dart';

Debt testDebt({
  String id = 'd1',
  String name = 'Loan from Ama',
  DebtKind kind = DebtKind.owed,
  int principal = 100000,
  int? outstanding,
  String? status,
  DateTime? due,
}) {
  final left = outstanding ?? principal;
  return Debt(
    id: id,
    name: name,
    kind: kind,
    principal: Money(principal, 'GHS'),
    outstanding: Money(left, 'GHS'),
    status:
        status ??
        (left == 0
            ? 'SETTLED'
            : left < principal
            ? 'PARTIALLY_PAID'
            : 'ACTIVE'),
    dueDate: due,
  );
}

class FakeDebtRepository implements DebtRepository {
  FakeDebtRepository([List<Debt>? debts]) : debts = debts ?? [testDebt()];

  final List<Debt> debts;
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
  Future<List<Debt>> list() async {
    _fail();
    return List.of(debts);
  }

  @override
  Future<Debt> create({
    required String name,
    required DebtKind kind,
    required int principalMinor,
    required String currency,
    DateTime? dueDate,
    String? accountId,
  }) async {
    calls.add(
      'create $name ${kind.apiValue} $principalMinor ${accountId ?? '-'}',
    );
    _fail();
    final d = testDebt(
      id: 'd${debts.length + 1}',
      name: name.trim(),
      kind: kind,
      principal: principalMinor,
      due: dueDate,
    );
    debts.add(d);
    return d;
  }

  @override
  Future<void> pay(
    String debtId, {
    required int amountMinor,
    required String currency,
    required String accountId,
    DateTime? at,
    required String key,
  }) async {
    calls.add('pay $debtId $amountMinor $accountId key=$key');
    _fail();
    final i = debts.indexWhere((d) => d.id == debtId);
    final d = debts[i];
    debts[i] = testDebt(
      id: d.id,
      name: d.name,
      kind: d.kind,
      principal: d.principal.minor,
      outstanding: d.outstanding.minor - amountMinor,
      due: d.dueDate,
    );
  }
}
