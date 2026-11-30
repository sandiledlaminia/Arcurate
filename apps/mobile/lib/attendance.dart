import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

const attendanceOrigin = String.fromEnvironment('ATTENDANCE_ORIGIN');
final _idPattern = RegExp(r'^[A-Za-z0-9_-]{1,128}$');

String newAttendanceRequestId() => List.generate(
  16,
  (_) => Random.secure().nextInt(256).toRadixString(16).padLeft(2, '0'),
).join();

Uri? parseAttendanceOrigin(String configuredOrigin) {
  final origin = Uri.tryParse(configuredOrigin);
  if (origin == null ||
      origin.scheme != 'https' ||
      origin.host.isEmpty ||
      origin.userInfo.isNotEmpty ||
      origin.path.isNotEmpty && origin.path != '/' ||
      origin.hasQuery ||
      origin.hasFragment) {
    return null;
  }
  return origin;
}

class AttendanceTap {
  AttendanceTap(this.tenantId, this.tagId)
    : requestId = newAttendanceRequestId();

  final String tenantId;
  final String tagId;
  final String requestId;

  static AttendanceTap? fromUri(
    Uri uri, {
    String configuredOrigin = attendanceOrigin,
  }) {
    final origin = parseAttendanceOrigin(configuredOrigin);
    if (origin == null ||
        uri.scheme != 'https' ||
        uri.host != origin.host ||
        uri.port != origin.port ||
        uri.userInfo.isNotEmpty ||
        uri.path != '/attend') {
      return null;
    }
    final tenant = uri.queryParameters['tenant'];
    final tag = uri.queryParameters['tag'];
    if (tenant == null ||
        tag == null ||
        !_idPattern.hasMatch(tenant) ||
        !_idPattern.hasMatch(tag)) {
      return null;
    }
    return AttendanceTap(tenant, tag);
  }
}

Future<String> markAttendance(AttendanceTap tap, User user) async {
  return _sendAttendance({
    'tenantId': tap.tenantId,
    'tagId': tap.tagId,
    'requestId': tap.requestId,
  }, user);
}

Future<String> markSelfServiceAttendance({
  required String tenantId,
  required String action,
  required String requestId,
  required User user,
}) async {
  if (!_idPattern.hasMatch(tenantId) ||
      !_idPattern.hasMatch(requestId) ||
      (action != 'check-in' && action != 'check-out')) {
    throw ArgumentError('Invalid attendance request.');
  }
  return _sendAttendance({
    'tenantId': tenantId,
    'action': action,
    'requestId': requestId,
  }, user);
}

Future<String> _sendAttendance(Map<String, String> payload, User user) async {
  final origin = parseAttendanceOrigin(attendanceOrigin);
  if (origin == null) {
    throw StateError('Attendance is not configured for this app build.');
  }
  final token = await user.getIdToken();
  if (token == null) {
    throw StateError('Your session has expired. Sign in again.');
  }
  final client = HttpClient();
  try {
    final request = await client
        .postUrl(origin.resolve('/api/attendance'))
        .timeout(const Duration(seconds: 30));
    request.followRedirects = false;
    request.headers.contentType = ContentType.json;
    request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
    request.write(jsonEncode(payload));
    final response = await request.close().timeout(const Duration(seconds: 30));
    final text = await utf8.decoder
        .bind(response)
        .join()
        .timeout(const Duration(seconds: 30));
    final result = jsonDecode(text);
    if (result is! Map<String, dynamic>) {
      throw const FormatException('Invalid attendance response.');
    }
    if (response.statusCode != 200) {
      throw StateError(
        result['error'] is String
            ? result['error'] as String
            : 'Could not mark attendance.',
      );
    }
    if (result['day'] is! String) {
      throw const FormatException('Invalid attendance response.');
    }
    if (payload.containsKey('action') &&
        result['action'] != payload['action']) {
      throw const FormatException('Invalid attendance response.');
    }
    final action = switch (result['action']) {
      'check-in' => 'Checked in.',
      'check-out' => 'Checked out.',
      'duplicate' =>
        'Already checked in. Wait at least one minute before checking out.',
      'complete' =>
        'Your check-in and check-out have already been recorded today.',
      _ => throw const FormatException('Invalid attendance response.'),
    };
    return '$action ${result['day']}. This is unverified and subject to review.';
  } finally {
    client.close(force: true);
  }
}

class AttendanceHandler extends StatefulWidget {
  const AttendanceHandler({
    super.key,
    required this.pendingTap,
    required this.child,
  });
  final ValueNotifier<AttendanceTap?> pendingTap;
  final Widget child;

  @override
  State<AttendanceHandler> createState() => _AttendanceHandlerState();
}

class _AttendanceHandlerState extends State<AttendanceHandler> {
  bool _showing = false;

  @override
  void initState() {
    super.initState();
    widget.pendingTap.addListener(_schedule);
    _schedule();
  }

  void _schedule() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _showPending();
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  }

  Future<void> _showPending() async {
    final tap = widget.pendingTap.value;
    final user = FirebaseAuth.instance.currentUser;
    if (_showing || tap == null || user == null) return;
    _showing = true;
    widget.pendingTap.value = null;
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (context) => _AttendanceDialog(tap: tap, user: user),
    );
    _showing = false;
    if (mounted) _showPending();
  }

  @override
  void dispose() {
    widget.pendingTap.removeListener(_schedule);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

class _AttendanceDialog extends StatefulWidget {
  const _AttendanceDialog({required this.tap, required this.user});
  final AttendanceTap tap;
  final User user;

  @override
  State<_AttendanceDialog> createState() => _AttendanceDialogState();
}

class _AttendanceDialogState extends State<_AttendanceDialog> {
  String _message = 'Marking attendance...';
  bool _busy = true;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _submit();
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _failed = false;
      _message = 'Marking attendance...';
    });
    try {
      final message = await markAttendance(widget.tap, widget.user);
      if (mounted) setState(() => _message = message);
    } catch (error) {
      if (mounted) {
        setState(() {
          _message = 'Could not mark attendance: $error';
          _failed = true;
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Attendance'),
    content: Text(_message),
    actions: [
      if (_failed)
        TextButton(
          onPressed: _busy ? null : _submit,
          child: const Text('Retry'),
        ),
      TextButton(
        onPressed: _busy ? null : () => Navigator.pop(context),
        child: const Text('Close'),
      ),
    ],
  );
}
