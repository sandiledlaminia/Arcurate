import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'employee_portal.dart';
import 'timesheet.dart';

/// Shown once per day before the portal. Clocking in is optional.
class DailyClockGate extends StatefulWidget {
  const DailyClockGate({super.key, required this.identity, required this.child});

  final EmployeeIdentity identity;
  final Widget child;

  @override
  State<DailyClockGate> createState() => _DailyClockGateState();
}

class _DailyClockGateState extends State<DailyClockGate> {
  late final String _key =
      'clock-prompt:${widget.identity.uid}:${johannesburgDay(DateTime.now())}';
  bool? _show;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _check();
  }

  Future<void> _check() async {
    var show = false;
    try {
      if (!isMorning(DateTime.now())) {
        if (mounted) setState(() => _show = false);
        return;
      }
      final preferences = await SharedPreferences.getInstance();
      if (preferences.getBool(_key) != true) {
        final clocked = await hasClockedInToday(
          tenantId: widget.identity.tenantId,
          employeeId: widget.identity.employeeId,
        );
        show = !clocked;
      }
    } catch (_) {
      show = false;
    }
    if (mounted) setState(() => _show = show);
  }

  Future<void> _proceed() async {
    if (mounted) setState(() => _show = false);
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.setBool(_key, true);
    } catch (_) {}
  }

  Future<void> _clockIn() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await clockSelfService(
        uid: widget.identity.uid,
        tenantId: widget.identity.tenantId,
        employeeId: widget.identity.employeeId,
        employeeName: widget.identity.employeeName,
        action: 'check-in',
      );
      await _proceed();
    } catch (error) {
      if (error is ClockException && error.message.contains('already')) {
        await _proceed();
      } else if (mounted) {
        setState(() => _error = clockErrorMessage(error));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final show = _show;
    if (show == null) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (!show) return widget.child;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Good day, ${widget.identity.employeeName}',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Are you at work? Clock in to start your day, or continue to the app without clocking in.',
                    textAlign: TextAlign.center,
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Theme.of(context).colorScheme.error),
                    ),
                  ],
                  const SizedBox(height: 24),
                  FilledButton(
                    onPressed: _busy ? null : _clockIn,
                    child: Text(_busy ? 'Clocking in…' : 'Clock in'),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton(
                    onPressed: _busy ? null : _proceed,
                    child: const Text('Proceed to app'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
