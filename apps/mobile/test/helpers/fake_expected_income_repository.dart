import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/income/data/expected_income_repository.dart';
import 'package:spendsense/features/income/domain/expected_income.dart';
import 'package:spendsense/shared/models/api_response.dart';
import 'package:spendsense/shared/models/money.dart';

ExpectedIncome testIncome({
  String id = 'e1',
  int amount = 300000,
  DateTime? date,
  String? notes = 'Salary',
  IncomeStatus status = IncomeStatus.expected,
  IncomeConfidence confidence = IncomeConfidence.high,
}) => ExpectedIncome(
  id: id,
  amount: Money(amount, 'GHS'),
  expectedDate: date ?? DateTime.now().add(const Duration(days: 5)),
  confidence: confidence,
  status: status,
  notes: notes,
);

/// Open expected income in memory; [failure] fails the next call.
class FakeExpectedIncomeRepository implements ExpectedIncomeRepository {
  FakeExpectedIncomeRepository([List<ExpectedIncome>? items])
    : items = items ?? [testIncome()];

  final List<ExpectedIncome> items;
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
  Future<Paged<ExpectedIncome>> listOpen({String? cursor, int? limit}) async {
    _fail();
    return Paged(
      items: items.where((e) => e.status.isOpen).toList(),
      pagination: const Pagination(limit: 100, hasMore: false),
    );
  }

  @override
  Future<ExpectedIncome> create({
    required int amountMinor,
    required String currency,
    required DateTime expectedDate,
    required IncomeConfidence confidence,
    String? notes,
  }) async {
    calls.add(
      'create $amountMinor $currency ${confidence.apiValue} ${notes ?? '-'}',
    );
    _fail();
    final e = testIncome(
      id: 'e${items.length + 1}',
      amount: amountMinor,
      date: expectedDate,
      notes: notes,
      confidence: confidence,
    );
    items.add(e);
    return e;
  }

  void _close(String id, IncomeStatus status) {
    final i = items.indexWhere((e) => e.id == id);
    final e = items[i];
    items[i] = testIncome(
      id: e.id,
      amount: e.amount.minor,
      date: e.expectedDate,
      notes: e.notes,
      status: status,
    );
  }

  @override
  Future<void> receive(
    String id, {
    required String accountId,
    int? receivedMinor,
    DateTime? receivedAt,
    String? categoryId,
    required String key,
  }) async {
    calls.add(
      'receive $id $accountId ${receivedMinor ?? '-'} ${categoryId ?? '-'} '
      'key=$key',
    );
    _fail();
    _close(id, IncomeStatus.received);
  }

  @override
  Future<void> cancel(String id) async {
    calls.add('cancel $id');
    _fail();
    _close(id, IncomeStatus.cancelled);
  }
}
