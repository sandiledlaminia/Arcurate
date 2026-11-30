import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import 'widgets/app_fields.dart';
import 'attendance.dart';

double? parseTimesheetHours(String value) {
  final trimmed = value.trim();
  if (!RegExp(r'^\d{1,2}(?:\.\d{1,2})?$').hasMatch(trimmed)) return null;
  final hours = double.parse(trimmed);
  return hours <= 24 ? hours : null;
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
  bool _clocking = false;
  String? _clockError;
  String? _clockMessage;
  final Map<String, String> _clockRequestIds = {};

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

  Future<void> _clock(String action) async {
    setState(() {
      _clocking = true;
      _clockError = null;
      _clockMessage = null;
    });
    try {
      final user = FirebaseAuth.instance.currentUser;
      if (user == null || user.uid != widget.uid) {
        throw StateError('Your session has expired. Sign in again.');
      }
      final requestId = _clockRequestIds.putIfAbsent(
        action,
        newAttendanceRequestId,
      );
      final message = await markSelfServiceAttendance(
        tenantId: widget.tenantId,
        action: action,
        requestId: requestId,
        user: user,
      );
      _clockRequestIds.remove(action);
      if (mounted) setState(() => _clockMessage = message);
    } catch (error) {
      if (mounted) {
        setState(() => _clockError = 'Could not mark attendance: $error');
      }
    } finally {
      if (mounted) setState(() => _clocking = false);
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
                  'Clock in or out',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Attendance is unverified and subject to HR review. Days use Africa/Johannesburg time.',
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  children: [
                    FilledButton(
                      onPressed: _clocking ? null : () => _clock('check-in'),
                      child: const Text('Clock in'),
                    ),
                    OutlinedButton(
                      onPressed: _clocking ? null : () => _clock('check-out'),
                      child: const Text('Clock out'),
                    ),
                  ],
                ),
                if (_clockError != null)
                  Text(
                    _clockError!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                if (_clockMessage != null) Text(_clockMessage!),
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
        const SizedBox(height: 24),
        const Text(
          'Your timesheets',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
        ),
        StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
          stream: _entries,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return Text('Could not load timesheets: ${snapshot.error}');
            }
            if (!snapshot.hasData) return const Text('Loading timesheets…');
            final entries = snapshot.data!.docs.toList()
              ..sort(
                (a, b) => (b.data()['day'] as String).compareTo(
                  a.data()['day'] as String,
                ),
              );
            if (entries.isEmpty) return const Text('No timesheets yet.');
            return Column(
              children: entries.map((entry) {
                final data = entry.data();
                return ListTile(
                  title: Text('${data['day']} · ${data['hours']} hours'),
                  trailing: TextButton(
                    onPressed: _saving
                        ? null
                        : () {
                            setState(() {
                              try {
                                _day = _dateFormat.parseStrict(
                                  data['day'] as String,
                                );
                                _hours.text = '${data['hours']}';
                                _message = null;
                                _error = null;
                              } on FormatException {
                                _error = 'This timesheet has an invalid date.';
                                _message = null;
                              }
                            });
                          },
                    child: const Text('Edit'),
                  ),
                );
              }).toList(),
            );
          },
        ),
      ],
    );
  }
}
