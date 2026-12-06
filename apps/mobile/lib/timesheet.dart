import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import 'widgets/app_fields.dart';
import 'timesheet_calendar.dart';

// Attendance days are Africa/Johannesburg (UTC+2, no DST), matching the security rules.
String johannesburgDay(DateTime now) =>
    DateFormat('yyyy-MM-dd').format(now.toUtc().add(const Duration(hours: 2)));

// The daily clock-in prompt only appears before noon, Africa/Johannesburg time (UTC+2).
bool isMorning(DateTime now) => now.toUtc().add(const Duration(hours: 2)).hour < 12;

// Hours between check-in and check-out, rounded to 2 decimals and capped at 24.
double clockedHours(DateTime checkIn, DateTime checkOut) {
  final hours = checkOut.difference(checkIn).inMilliseconds / 3600000;
  return (hours.clamp(0, 24) * 100).round() / 100;
}

class ClockException implements Exception {
  const ClockException(this.message);
  final String message;
}

String clockErrorMessage(Object error) {
  if (error is ClockException) return error.message;
  if (error is FirebaseException) {
    return error.code == 'permission-denied'
        ? 'Could not record this. Check that your device date and time are correct and that your account is active.'
        : 'Could not mark attendance: ${error.message ?? error.code}';
  }
  return 'Could not mark attendance: $error';
}

// Writes the clock record straight to Firestore; the rules allow one check-in
// and one check-out per employee per Johannesburg day.
Future<void> clockSelfService({
  required String uid,
  required String tenantId,
  required String employeeId,
  required String employeeName,
  required String action,
}) async {
  final user = FirebaseAuth.instance.currentUser;
  if (user == null || user.uid != uid) {
    throw const ClockException('Your session has expired. Sign in again.');
  }
  final name = employeeName.trim();
  final day = johannesburgDay(DateTime.now());
  final ref = FirebaseFirestore.instance
      .collection('tenants')
      .doc(tenantId)
      .collection('attendance')
      .doc('${employeeId}__$day');
  await FirebaseFirestore.instance.runTransaction((transaction) async {
    final snapshot = await transaction.get(ref);
    if (action == 'check-in') {
      if (snapshot.exists) throw const ClockException('You have already checked in today.');
      transaction.set(ref, {
        'employeeId': employeeId,
        'employeeName': name.isEmpty ? employeeId : name,
        'uid': uid,
        'day': day,
        'checkInAt': FieldValue.serverTimestamp(),
        'checkInSource': 'self-service',
        'verification': 'unverified',
        'reviewStatus': 'pending',
      });
    } else {
      if (!snapshot.exists) throw const ClockException('Check in before checking out.');
      if (snapshot.data()?['checkOutAt'] != null) {
        throw const ClockException('You have already checked out today.');
      }
      transaction.update(ref, {
        'checkOutAt': FieldValue.serverTimestamp(),
        'checkOutSource': 'self-service',
        'reviewStatus': 'pending',
        'reviewedBy': null,
        'reviewedAt': null,
      });
      // The clocked hours become that day's timesheet (replacing any earlier entry).
      final checkInAt = snapshot.data()?['checkInAt'];
      if (checkInAt is Timestamp) {
        transaction.set(
          FirebaseFirestore.instance
              .collection('tenants')
              .doc(tenantId)
              .collection('timesheets')
              .doc('${employeeId}__$day'),
          {
            'employeeId': employeeId,
            'day': day,
            'hours': clockedHours(checkInAt.toDate(), DateTime.now()),
            'updatedBy': uid,
            'updatedAt': FieldValue.serverTimestamp(),
          },
        );
      }
    }
  });
}

// Whether today's attendance record exists.
Future<bool> hasClockedInToday({
  required String tenantId,
  required String employeeId,
}) async {
  final day = johannesburgDay(DateTime.now());
  final snapshot = await FirebaseFirestore.instance
      .collection('tenants')
      .doc(tenantId)
      .collection('attendance')
      .doc('${employeeId}__$day')
      .get();
  return snapshot.exists;
}

double? parseTimesheetHours(String value) {
  final trimmed = value.trim();
  if (!RegExp(r'^\d{1,2}(?:\.\d{1,2})?$').hasMatch(trimmed)) return null;
  final hours = double.parse(trimmed);
  return hours <= 24 ? hours : null;
}

// Two side-by-side buttons; results show as a snack bar rather than inline text.
class ClockButtons extends StatefulWidget {
  const ClockButtons({
    super.key,
    required this.uid,
    required this.tenantId,
    required this.employeeId,
    required this.employeeName,
  });

  final String uid;
  final String tenantId;
  final String employeeId;
  final String employeeName;

  @override
  State<ClockButtons> createState() => _ClockButtonsState();
}

class _ClockButtonsState extends State<ClockButtons> {
  bool _clocking = false;

  Future<void> _clock(String action) async {
    setState(() => _clocking = true);
    String message;
    try {
      await clockSelfService(
        uid: widget.uid,
        tenantId: widget.tenantId,
        employeeId: widget.employeeId,
        employeeName: widget.employeeName,
        action: action,
      );
      message = action == 'check-in' ? 'Checked in.' : 'Checked out.';
    } catch (error) {
      message = clockErrorMessage(error);
    }
    if (!mounted) return;
    setState(() => _clocking = false);
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: FilledButton(
            onPressed: _clocking ? null : () => _clock('check-in'),
            child: const Text('Clock in'),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: OutlinedButton(
            onPressed: _clocking ? null : () => _clock('check-out'),
            child: const Text('Clock out'),
          ),
        ),
      ],
    );
  }
}

class TimesheetPage extends StatefulWidget {
  const TimesheetPage({
    super.key,
    required this.uid,
    required this.tenantId,
    required this.employeeId,
  });

  final String uid;
  final String tenantId;
  final String employeeId;

  @override
  State<TimesheetPage> createState() => _TimesheetPageState();
}

class _TimesheetPageState extends State<TimesheetPage> {
  final _hours = TextEditingController();
  final _dateFormat = DateFormat('yyyy-MM-dd');
  late final Stream<QuerySnapshot<Map<String, dynamic>>> _entries;
  DateTime _day = DateTime.now();
  String? _error;
  String? _message;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _entries = FirebaseFirestore.instance
        .collection('tenants')
        .doc(widget.tenantId)
        .collection('timesheets')
        .where('employeeId', isEqualTo: widget.employeeId)
        .snapshots();
  }

  @override
  void dispose() {
    _hours.dispose();
    super.dispose();
  }

  Future<void> _pickDay() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _day,
      firstDate: DateTime(1900),
      lastDate: DateTime(2100, 12, 31),
    );
    if (picked != null && mounted) setState(() => _day = picked);
  }

  Future<void> _save() async {
    final hours = parseTimesheetHours(_hours.text);
    if (hours == null) {
      setState(() {
        _error = 'Enter 0–24 hours with at most two decimal places.';
        _message = null;
      });
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });
    final day = _dateFormat.format(_day);
    try {
      await FirebaseFirestore.instance
          .collection('tenants')
          .doc(widget.tenantId)
          .collection('timesheets')
          .doc('${widget.employeeId}__$day')
          .set({
            'employeeId': widget.employeeId,
            'day': day,
            'hours': hours,
            'updatedBy': widget.uid,
            'updatedAt': FieldValue.serverTimestamp(),
          });
      if (mounted) {
        setState(() {
          _message = 'Timesheet saved. Saving the same date again updates it.';
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = 'Could not save your timesheet: $error');
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Timesheet calendar',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
                  stream: _entries,
                  builder: (context, snapshot) {
                    final docs = snapshot.data?.docs ?? const [];
                    return TimesheetCalendar(
                      submittedDays: {
                        for (final d in docs) d.data()['day'] as String,
                      },
                      selected: _day,
                      onSelect: (day) => setState(() {
                        _day = day;
                        final key = _dateFormat.format(day);
                        final existing = docs
                            .where((d) => d.data()['day'] == key)
                            .firstOrNull;
                        _hours.text = existing == null
                            ? ''
                            : '${existing.data()['hours']}';
                        _message = null;
                        _error = null;
                      }),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Daily timesheet',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Enter decimal hours for each day. You can edit past days.',
                ),
                const SizedBox(height: 16),
                AppPickerField(
                  label: 'Date',
                  value: _dateFormat.format(_day),
                  placeholder: 'Choose date',
                  onTap: _saving ? null : _pickDay,
                ),
                const SizedBox(height: 14),
                AppTextField(
                  label: 'Hours',
                  controller: _hours,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  enabled: !_saving,
                  hintText: 'For example, 7.5',
                ),
                const SizedBox(height: 4),
                const Text(
                  '7.5 means 7 hours 30 minutes.',
                  style: TextStyle(fontSize: 12),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ],
                if (_message != null) ...[
                  const SizedBox(height: 8),
                  Text(_message!),
                ],
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: _saving ? null : _save,
                    child: Text(_saving ? 'Saving…' : 'Save hours'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
