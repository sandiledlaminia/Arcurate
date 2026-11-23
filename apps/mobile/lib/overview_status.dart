class UpcomingDay {
  const UpcomingDay({
    required this.label,
    required this.start,
    required this.end,
  });

  final String label;
  final DateTime start;
  final DateTime end;
}

String upcomingDaySummary(List<UpcomingDay> days, DateTime now) {
  final today = DateTime(now.year, now.month, now.day);
  final upcoming = days.where((day) {
    final end = DateTime(day.end.year, day.end.month, day.end.day);
    return !end.isBefore(today);
  }).toList()..sort((a, b) => a.start.compareTo(b.start));
  if (upcoming.isEmpty) return 'No upcoming leave or holidays';
  final day = upcoming.first;
  final start = DateTime(day.start.year, day.start.month, day.start.day);
  final count = start.isBefore(today)
      ? 0
      : DateTime.utc(
          start.year,
          start.month,
          start.day,
        ).difference(DateTime.utc(today.year, today.month, today.day)).inDays;
  if (count == 0) return '${day.label} today';
  if (count == 1) return '${day.label} in 1 day';
  return '${day.label} in $count days';
}

String currentPayslipSummary(Iterable<String> periods, DateTime now) {
  final period =
      '${now.year.toString().padLeft(4, '0')}-'
      '${now.month.toString().padLeft(2, '0')}';
  return periods.contains(period) ? 'Ready to view' : 'Not yet available';
}
