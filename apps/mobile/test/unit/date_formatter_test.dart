import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/formatting/date_formatter.dart';

void main() {
  final now = DateTime(2026, 12, 27, 9);

  test('day headers', () {
    expect(
      DateFormatter.dayHeader(DateTime(2026, 12, 27, 23, 59), now),
      'Today',
    );
    expect(
      DateFormatter.dayHeader(DateTime(2026, 12, 26, 0, 1), now),
      'Yesterday',
    );
    expect(DateFormatter.dayHeader(DateTime(2026, 12, 14), now), 'Mon 14 Dec');
    expect(
      DateFormatter.dayHeader(DateTime(2025, 12, 14), now),
      'Sun 14 Dec 2025',
    );
  });

  test('dates and times', () {
    expect(DateFormatter.date(DateTime(2026, 1, 5)), '5 Jan 2026');
    expect(DateFormatter.time(DateTime(2026, 1, 5, 9, 5)), '09:05');
    expect(
      DateFormatter.sameDay(DateTime(2026, 1, 5, 1), DateTime(2026, 1, 5, 23)),
      isTrue,
    );
  });

  test('due text', () {
    final d = DateTime(2026, 12, 27, 10);
    expect(DateFormatter.due(DateTime(2026, 12, 27), d), 'Due today');
    expect(DateFormatter.due(DateTime(2026, 12, 28), d), 'Due tomorrow');
    expect(DateFormatter.due(DateTime(2026, 12, 26), d), 'Was due yesterday');
    expect(DateFormatter.due(DateTime(2027, 1, 5), d), 'Due Tue 5 Jan 2027');
    expect(DateFormatter.due(DateTime(2026, 12, 20), d), 'Was due Sun 20 Dec');
  });
}
