import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/shared/models/api_response.dart';
import 'package:spendsense/shared/models/money.dart';

void main() {
  test('parses an object response', () {
    final name = parseObject({
      'success': true,
      'data': {'name': 'MoMo'},
    }, (j) => j['name'] as String);
    expect(name, 'MoMo');
  });

  test('parses a page', () {
    final page = Paged.parse({
      'success': true,
      'data': [
        {'id': 'a'},
        {'id': 'b'},
      ],
      'pagination': {'limit': 2, 'hasMore': true, 'nextCursor': 'c1'},
    }, (j) => j['id'] as String);
    expect(page.items, ['a', 'b']);
    expect(page.pagination.hasMore, isTrue);
    expect(page.pagination.nextCursor, 'c1');
  });

  test('malformed bodies become a calm failure, not a crash', () {
    final malformed = isA<AppFailure>().having(
      (f) => f.kind,
      'kind',
      FailureKind.unknown,
    );
    expect(() => parseObject({'success': true}, (j) => j), throwsA(malformed));
    expect(
      () => parseObject({'success': true, 'data': []}, (j) => j),
      throwsA(malformed),
    );
    expect(
      () => parseObject({
        'success': true,
        'data': {'name': 1},
      }, (j) => j['name'] as String),
      throwsA(malformed),
    );
    expect(
      () => Paged.parse({'success': true, 'data': []}, (j) => j),
      throwsA(malformed),
    );
  });

  test('money is parsed from minor-unit strings, never doubles', () {
    final m = Money.fromJson({'amount': '-15000', 'currency': 'GHS'});
    expect(m, const Money(-15000, 'GHS'));
    expect(m.isNegative, isTrue);
    expect(m.toApi(), '-15000');
    expect(Money.parse('9007199254740993', 'GHS').minor, 9007199254740993);
    expect(() => Money.parse(150.0, 'GHS'), throwsFormatException);
    expect(() => Money.parse('1.50', 'GHS'), throwsFormatException);
  });
}
