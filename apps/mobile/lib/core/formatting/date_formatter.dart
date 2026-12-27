/// Short, plain dates (UI skill §5: "Today", "Yesterday", "Mon 15 Dec").
abstract final class DateFormatter {
  static const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  static const _months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  static DateTime _day(DateTime d) => DateTime(d.year, d.month, d.day);

  /// A list section header for [date] (local time) relative to [now].
  static String dayHeader(DateTime date, DateTime now) {
    final d = _day(date.toLocal());
    final today = _day(now);
    final diff = today.difference(d).inDays;
    if (diff == 0) return 'Today';
    if (diff == 1) return 'Yesterday';
    final base = '${_weekdays[d.weekday - 1]} ${d.day} ${_months[d.month - 1]}';
    return d.year == today.year ? base : '$base ${d.year}';
  }

  /// "15 Dec 2026".
  static String date(DateTime date) {
    final d = date.toLocal();
    return '${d.day} ${_months[d.month - 1]} ${d.year}';
  }

  /// "09:05".
  static String time(DateTime date) {
    final d = date.toLocal();
    return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
  }

  /// Whether two instants fall on the same local calendar day.
  static bool sameDay(DateTime a, DateTime b) =>
      _day(a.toLocal()) == _day(b.toLocal());

  /// "Due today", "Due tomorrow", "Due Mon 5 Jan", "Was due Fri 26 Dec".
  static String due(DateTime day, DateTime now) {
    final today = _day(now);
    final d = _day(day);
    final diff = d.difference(today).inDays;
    if (diff == 0) return 'Due today';
    if (diff == 1) return 'Due tomorrow';
    if (diff == -1) return 'Was due yesterday';
    final label = dayHeader(d, now);
    return diff < 0 ? 'Was due $label' : 'Due $label';
  }
}
