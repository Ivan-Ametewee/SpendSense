import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/commitments/data/commitment_repository.dart';
import 'package:spendsense/features/commitments/domain/commitment.dart';
import 'package:spendsense/shared/models/api_response.dart';
import 'package:spendsense/shared/models/money.dart';

Commitment testCommitment({
  String id = 'c1',
  String name = 'Rent',
  int amount = 120000,
  Recurrence recurrence = Recurrence.monthly,
  CommitmentStatus status = CommitmentStatus.active,
  bool isMandatory = true,
  DateTime? next,
}) => Commitment(
  id: id,
  name: name,
  amount: Money(amount, 'GHS'),
  recurrence: recurrence,
  status: status,
  isMandatory: isMandatory,
  nextDueDate: next ?? DateTime.now().add(const Duration(days: 4)),
);

BillDue testBill({
  String id = 's1',
  String name = 'Rent',
  int amount = 120000,
  DateTime? due,
  bool isExpense = true,
}) => BillDue(
  id: id,
  commitmentId: 'c1',
  name: name,
  amount: Money(amount, 'GHS'),
  dueDate: due ?? DateTime.now().add(const Duration(days: 4)),
  status: 'EXPECTED',
  isExpense: isExpense,
);

class FakeCommitmentRepository implements CommitmentRepository {
  FakeCommitmentRepository({
    List<Commitment>? commitments,
    List<BillDue>? bills,
  }) : commitments = commitments ?? [testCommitment()],
       bills = bills ?? [testBill()];

  final List<Commitment> commitments;
  final List<BillDue> bills;
  AppFailure? failure;
  final calls = <String>[];

  void _fail() {
    final f = failure;
    if (f != null) {
      failure = null;
      throw f;
    }
  }

  Paged<T> _page<T>(List<T> items) => Paged(
    items: List.of(items),
    pagination: const Pagination(limit: 100, hasMore: false),
  );

  @override
  Future<Paged<Commitment>> list({String? cursor, int? limit}) async {
    _fail();
    return _page(commitments);
  }

  @override
  Future<Paged<BillDue>> listDue({String? cursor, int? limit}) async {
    _fail();
    return _page(bills);
  }

  @override
  Future<Commitment> create({
    required String name,
    required int amountMinor,
    required String currency,
    required Recurrence recurrence,
    required DateTime firstDueDate,
    required bool isMandatory,
  }) async {
    calls.add(
      'create $name $amountMinor ${recurrence.apiValue} '
      '${isMandatory ? 'essential' : 'optional'}',
    );
    _fail();
    final c = testCommitment(
      id: 'c${commitments.length + 1}',
      name: name.trim(),
      amount: amountMinor,
      recurrence: recurrence,
      isMandatory: isMandatory,
      next: firstDueDate,
    );
    commitments.add(c);
    bills.add(
      testBill(
        id: 's${bills.length + 1}',
        name: c.name,
        amount: amountMinor,
        due: firstDueDate,
      ),
    );
    return c;
  }

  @override
  Future<void> pay(
    String eventId, {
    required String accountId,
    int? amountMinor,
    DateTime? paidAt,
    String? categoryId,
    required String key,
  }) async {
    calls.add('pay $eventId $accountId ${amountMinor ?? '-'} key=$key');
    _fail();
    bills.removeWhere((b) => b.id == eventId);
  }
}
