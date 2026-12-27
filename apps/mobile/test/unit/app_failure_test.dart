import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';

void main() {
  test('maps backend codes before status codes', () {
    AppFailure f(int? s, [String? c]) =>
        AppFailure.fromApi(statusCode: s, code: c);
    expect(f(400, 'VALIDATION_ERROR').kind, FailureKind.validation);
    expect(f(404, 'RESOURCE_NOT_FOUND').kind, FailureKind.notFound);
    expect(f(409, 'IDEMPOTENCY_KEY_REUSED').kind, FailureKind.conflict);
    expect(f(502, 'AI_RESPONSE_INVALID').kind, FailureKind.unavailable);
    expect(f(422, 'INSUFFICIENT_FINANCIAL_DATA').kind, FailureKind.business);
    expect(f(401).kind, FailureKind.unauthorized);
    expect(f(412).kind, FailureKind.conflict);
    expect(f(500).kind, FailureKind.server);
    expect(f(null).kind, FailureKind.unknown);
  });

  test('shows server copy only for user-facing kinds', () {
    final business = AppFailure.fromApi(
      statusCode: 422,
      code: 'ACCOUNT_INACTIVE',
      message: 'This account is archived.',
    );
    expect(business.message, 'This account is archived.');
    final server = AppFailure.fromApi(
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'TypeError: x is undefined',
    );
    expect(server.message, isNot(contains('TypeError')));
    expect(server.message, AppFailure.defaultMessage(FailureKind.server));
  });

  test('exposes field errors', () {
    final f = AppFailure.fromApi(
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'The supplied information is invalid.',
      details: const [
        FieldError(
          field: 'amount',
          message: 'Amount must be greater than zero.',
        ),
      ],
    );
    expect(f.fieldMessage('amount'), 'Amount must be greater than zero.');
    expect(f.fieldMessage('name'), isNull);
  });

  test('every kind has calm copy', () {
    for (final k in FailureKind.values) {
      expect(AppFailure.defaultMessage(k), isNotEmpty);
      expect(AppFailure.defaultMessage(k), isNot(contains('!')));
    }
  });
}
