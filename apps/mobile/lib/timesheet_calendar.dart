import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

/// Monday-first grid of whole weeks covering [month]; null cells are padding.
List<DateTime?> monthGridDays(DateTime month) {
  final first = DateTime(month.year, month.month, 1);
  final offset = (first.weekday + 6) % 7;
  final length = DateTime(month.year, month.month + 1, 0).day;
  final cells = <DateTime?>[
    for (var i = 0; i < offset; i++) null,
    for (var d = 1; d <= length; d++) DateTime(month.year, month.month, d),
  ];
  while (cells.length % 7 != 0) {
    cells.add(null);
  }
  return cells;
}

class TimesheetCalendar extends StatefulWidget {
  const TimesheetCalendar({
    super.key,
    required this.submittedDays,
    required this.selected,
    required this.onSelect,
  });

  /// Days formatted as yyyy-MM-dd that have a submitted timesheet.
  final Set<String> submittedDays;
  final DateTime selected;
  final ValueChanged<DateTime> onSelect;

  @override
  State<TimesheetCalendar> createState() => _TimesheetCalendarState();
}

class _TimesheetCalendarState extends State<TimesheetCalendar> {
  static const _green = Color(0xFF16A34A);
  final _key = DateFormat('yyyy-MM-dd');
  late DateTime _month = DateTime(
    widget.selected.year,
    widget.selected.month,
  );

  void _shift(int delta) =>
      setState(() => _month = DateTime(_month.year, _month.month + delta));

  @override
  Widget build(BuildContext context) {
    final cells = monthGridDays(_month);
    final count = cells
        .whereType<DateTime>()
        .where((d) => widget.submittedDays.contains(_key.format(d)))
        .length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            IconButton(
              tooltip: 'Previous month',
              onPressed: () => _shift(-1),
              icon: const Icon(Icons.chevron_left),
            ),
            Text(
              '${DateFormat('MMMM yyyy').format(_month)} · $count submitted',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            IconButton(
              tooltip: 'Next month',
              onPressed: () => _shift(1),
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
        Row(
          children: [
            for (final name in ['M', 'T', 'W', 'T', 'F', 'S', 'S'])
              Expanded(child: Center(child: Text(name))),
          ],
        ),
        const SizedBox(height: 4),
        for (var week = 0; week < cells.length; week += 7)
          Row(
            children: [
              for (final day in cells.sublist(week, week + 7))
                Expanded(child: _cell(day)),
            ],
          ),
        const SizedBox(height: 8),
        const Row(
          children: [
            Icon(Icons.square, size: 12, color: _green),
            SizedBox(width: 6),
            Text('Timesheet submitted', style: TextStyle(fontSize: 12)),
          ],
        ),
      ],
    );
  }

  Widget _cell(DateTime? day) {
    if (day == null) return const SizedBox(height: 40);
    final key = _key.format(day);
    final done = widget.submittedDays.contains(key);
    final selected = key == _key.format(widget.selected);
    return Semantics(
      button: true,
      label: done ? '$key, timesheet submitted' : key,
      child: GestureDetector(
        onTap: () => widget.onSelect(day),
        child: Container(
          key: ValueKey('day-$key'),
          height: 40,
          margin: const EdgeInsets.all(2),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: done ? _green : null,
            border: Border.all(
              color: selected
                  ? Theme.of(context).colorScheme.primary
                  : Theme.of(context).dividerColor,
              width: selected ? 2 : 1,
            ),
          ),
          child: Text(
            '${day.day}',
            style: TextStyle(
              color: done ? Colors.white : null,
              fontWeight: done ? FontWeight.w700 : null,
            ),
          ),
        ),
      ),
    );
  }
}
