import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:iconsax_plus/iconsax_plus.dart';
import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';
import 'package:printing/printing.dart';

import 'employee_storage.dart';
import 'payslip_pdf.dart';
import 'widgets/segmented_loading_indicator.dart';

final _dateFormatter = DateFormat('d MMM yyyy');
final _monthFormatter = DateFormat('MMM');
final _dayFormatter = DateFormat('d');
final _payslipPeriodFormatter = DateFormat('MMMM yyyy');
final _moneyFormatter = NumberFormat('#,##0.00', 'en_US');

class EmployeeIdentity {
  const EmployeeIdentity({
    required this.uid,
    required this.email,
    required this.tenantId,
    required this.employeeId,
    required this.employeeName,
    required this.jobTitle,
    required this.companyName,
    required this.profilePhotoPath,
  });

  final String uid;
  final String email;
  final String tenantId;
  final String employeeId;
  final String employeeName;
  final String jobTitle;
  final String companyName;
  final String? profilePhotoPath;
}

class EmployeePortal extends StatefulWidget {
  const EmployeePortal({
    super.key,
    required this.identity,
    required this.onToggleTheme,
  });

  final EmployeeIdentity identity;
  final VoidCallback onToggleTheme;

  @override
  State<EmployeePortal> createState() => _EmployeePortalState();
}

class _EmployeePortalState extends State<EmployeePortal> {
  int _selectedIndex = 0;
  final Set<int> _visitedTabs = {0};

  void _selectTab(int index) {
    setState(() {
      _selectedIndex = index;
      _visitedTabs.add(index);
    });
  }

  @override
  Widget build(BuildContext context) {
    final identity = widget.identity;
    final pages = <Widget>[
      OverviewPage(identity: identity, onNavigate: _selectTab),
      if (_visitedTabs.contains(1))
        LeavePage(identity: identity)
      else
        const SizedBox.shrink(),
      if (_visitedTabs.contains(2))
        PayslipsPage(identity: identity)
      else
        const SizedBox.shrink(),
    ];

    return Scaffold(
      appBar: AppBar(
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              const ['My portal', 'Leave requests', 'Payslips'][_selectedIndex],
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            ),
            if (identity.companyName.isNotEmpty)
              Text(
                identity.companyName,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.secondary,
                  fontSize: 12,
                  fontWeight: FontWeight.normal,
                ),
              ),
          ],
        ),
        actions: [
          if (identity.profilePhotoPath != null)
            Padding(
              padding: const EdgeInsets.only(right: 4),
              child: _EmployeeAvatar(path: identity.profilePhotoPath!),
            ),
          IconButton(
            tooltip: 'Toggle theme',
            onPressed: widget.onToggleTheme,
            icon: Icon(
              Theme.of(context).brightness == Brightness.light
                  ? IconsaxPlusLinear.moon
                  : IconsaxPlusLinear.sun_1,
            ),
          ),
          IconButton(
            tooltip: 'Log out',
            onPressed: () => FirebaseAuth.instance.signOut(),
            icon: const Icon(IconsaxPlusLinear.logout),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(color: Theme.of(context).dividerColor, height: 1),
        ),
      ),
      body: IndexedStack(index: _selectedIndex, children: pages),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          border: Border(
            top: BorderSide(color: Theme.of(context).dividerColor),
          ),
        ),
        child: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: _selectTab,
          height: 68,
          elevation: 0,
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          indicatorColor: Theme.of(context).colorScheme.primary
              .withValues(alpha: 0.12),
          indicatorShape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
          animationDuration: const Duration(milliseconds: 240),
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          destinations: const [
            NavigationDestination(
              icon: Icon(IconsaxPlusLinear.category_2),
              selectedIcon: Icon(IconsaxPlusBold.category_2),
              label: 'Overview',
            ),
            NavigationDestination(
              icon: Icon(IconsaxPlusLinear.calendar_1),
              selectedIcon: Icon(IconsaxPlusBold.calendar_1),
              label: 'Leave',
            ),
            NavigationDestination(
              icon: Icon(IconsaxPlusLinear.wallet_2),
              selectedIcon: Icon(IconsaxPlusBold.wallet_2),
              label: 'Payslips',
            ),
          ],
        ),
      ),
    );
  }
}

class OverviewPage extends StatelessWidget {
  const OverviewPage({
    super.key,
    required this.identity,
    required this.onNavigate,
  });

  final EmployeeIdentity identity;
  final ValueChanged<int> onNavigate;

  @override
  Widget build(BuildContext context) {
    final firstName = identity.employeeName.trim().split(RegExp(r'\s+')).first;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 32),
      children: [
        const Text(
          'Employee self-service',
          style: TextStyle(
            color: Color(0xFF71717A),
            fontSize: 13,
            fontWeight: FontWeight.w500,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'Welcome, $firstName',
          style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Text(
          'Manage leave requests and access your payslips'
          '${identity.companyName.isEmpty ? '' : ' for ${identity.companyName}'}.',
          style: TextStyle(
            color: Theme.of(context).colorScheme.secondary,
            height: 1.5,
          ),
        ),
        const SizedBox(height: 24),
        PortalActionCard(
          icon: IconsaxPlusLinear.calendar_1,
          title: 'Request time off',
          description:
              'Submit leave dates and follow each request as it is reviewed.',
          action: 'Open leave requests',
          onTap: () => onNavigate(1),
        ),
        const SizedBox(height: 12),
        PortalActionCard(
          icon: IconsaxPlusLinear.wallet_2,
          title: 'View payslips',
          description:
              'Review finalized payslips and save a copy for your records.',
          action: 'Open payslips',
          onTap: () => onNavigate(2),
        ),
        const SizedBox(height: 28),
        const Text(
          'Current agenda',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 12),
        _Agenda(identity: identity),
      ],
    );
  }
}

class _Agenda extends StatefulWidget {
  const _Agenda({required this.identity});

  final EmployeeIdentity identity;

  @override
  State<_Agenda> createState() => _AgendaState();
}

class _AgendaState extends State<_Agenda> {
  late final Stream<QuerySnapshot<Map<String, dynamic>>> _leaveStream;
  late final Stream<QuerySnapshot<Map<String, dynamic>>> _eventStream;

  @override
  void initState() {
    super.initState();
    final db = FirebaseFirestore.instance;
    final identity = widget.identity;
    final today = DateFormat('yyyy-MM-dd').format(DateTime.now());
    _leaveStream = db
        .collection('tenants')
        .doc(identity.tenantId)
        .collection('leaveRequests')
        .where('employeeId', isEqualTo: identity.employeeId)
        .where('status', isEqualTo: 'approved')
        .where('endDate', isGreaterThanOrEqualTo: today)
        .orderBy('endDate')
        .snapshots();
    _eventStream = db
        .collection('tenants')
        .doc(identity.tenantId)
        .collection('calendarEvents')
        .where('endDate', isGreaterThanOrEqualTo: today)
        .orderBy('endDate')
        .snapshots();
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: _leaveStream,
      builder: (context, leaveSnapshot) {
        if (leaveSnapshot.hasError) {
          return _MessageCard(
            message: 'Could not load leave agenda: ${leaveSnapshot.error}',
            isError: true,
          );
        }
        if (!leaveSnapshot.hasData) {
          return const _MessageCard(
            message: 'Loading your agenda...',
            isLoading: true,
          );
        }
        return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
          stream: _eventStream,
          builder: (context, eventSnapshot) {
            if (eventSnapshot.hasError) {
              return _MessageCard(
                message:
                    'Could not load company events: ${eventSnapshot.error}',
                isError: true,
              );
            }
            if (!eventSnapshot.hasData) {
              return const _MessageCard(
                message: 'Loading your agenda...',
                isLoading: true,
              );
            }

            try {
              final entries = <_AgendaEntry>[
                ...leaveSnapshot.data!.docs
                    .map(LeaveRequest.fromDocument)
                    .where(
                      (request) =>
                          request.status == 'approved' &&
                          !_parseDate(request.endDate).isBefore(_today()),
                    )
                    .map(
                      (request) => _AgendaEntry(
                        title: _leaveTypeLabel(request.leaveType),
                        startDate: request.startDate,
                        endDate: request.endDate,
                        status: request.status,
                        isEvent: false,
                      ),
                    ),
                ...eventSnapshot.data!.docs.map(_AgendaEntry.fromDocument),
              ]..sort((a, b) => a.startDate.compareTo(b.startDate));
              if (entries.isEmpty) {
                return const _MessageCard(
                  message: 'No upcoming leave or company events.',
                );
              }
              return Column(
                children: [
                  for (final entry in entries.take(4))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: _AgendaCard(entry: entry),
                    ),
                ],
              );
            } on FormatException catch (error) {
              return _MessageCard(
                message: 'Could not read agenda data: ${error.message}',
                isError: true,
              );
            }
          },
        );
      },
    );
  }
}

class _AgendaEntry {
  const _AgendaEntry({
    required this.title,
    required this.startDate,
    required this.endDate,
    required this.status,
    required this.isEvent,
  });

  factory _AgendaEntry.fromDocument(
    QueryDocumentSnapshot<Map<String, dynamic>> document,
  ) {
    final data = document.data();
    final title = data['title'];
    final startDate = data['startDate'];
    final endDate = data['endDate'];
    final category = data['category'];
    if (title is! String ||
        startDate is! String ||
        endDate is! String ||
        category is! String) {
      throw const FormatException('A calendar event has invalid fields.');
    }
    _parseDate(startDate);
    _parseDate(endDate);
    return _AgendaEntry(
      title: title,
      startDate: startDate,
      endDate: endDate,
      status: category,
      isEvent: true,
    );
  }

  final String title;
  final String startDate;
  final String endDate;
  final String status;
  final bool isEvent;
}

class _AgendaCard extends StatelessWidget {
  const _AgendaCard({required this.entry});

  final _AgendaEntry entry;

  @override
  Widget build(BuildContext context) {
    final start = _parseDate(entry.startDate);
    final isSingleDay = entry.startDate == entry.endDate;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 44,
              child: Column(
                children: [
                  Text(
                    _monthFormatter.format(start).toUpperCase(),
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.secondary,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    _dayFormatter.format(start),
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    entry.title,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    isSingleDay
                        ? _formatDate(entry.startDate)
                        : '${_formatDate(entry.startDate)} – '
                              '${_formatDate(entry.endDate)}',
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.secondary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  StatusChip(
                    label: _capitalize(entry.status),
                    approved: entry.status == 'approved' || entry.isEvent,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class PortalActionCard extends StatelessWidget {
  const PortalActionCard({
    super.key,
    required this.icon,
    required this.title,
    required this.description,
    required this.action,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String description;
  final String action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.none,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 24),
              const SizedBox(height: 18),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 7),
              Text(
                description,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.secondary,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    action,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const Icon(IconsaxPlusLinear.arrow_right, size: 18),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class LeavePage extends StatefulWidget {
  const LeavePage({super.key, required this.identity});

  final EmployeeIdentity identity;

  @override
  State<LeavePage> createState() => _LeavePageState();
}

class _LeavePageState extends State<LeavePage> {
  final _reasonController = TextEditingController();
  late final Stream<QuerySnapshot<Map<String, dynamic>>> _requestsStream;
  PlatformFile? _attachmentFile;
  DateTime? _startDate;
  DateTime? _endDate;
  String _leaveType = 'annual';
  String? _error;
  String? _message;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _requestsStream = FirebaseFirestore.instance
        .collection('tenants')
        .doc(widget.identity.tenantId)
        .collection('leaveRequests')
        .where('employeeId', isEqualTo: widget.identity.employeeId)
        .orderBy('createdAt', descending: true)
        .snapshots();
  }

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  Future<void> _pickAttachment() async {
    try {
      final file = await FilePicker.pickFile(
        type: FileType.custom,
        allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png'],
      );
      if (file == null || !mounted) return;
      final fileSize = await file.length();
      if (!mounted) return;
      final validationError = validateLeaveAttachment(file.name, fileSize ?? 0);
      if (validationError != null || fileSize == null) {
        setState(() {
          _error = validationError ?? 'Could not read the selected attachment.';
          _message = null;
        });
        return;
      }
      setState(() {
        _attachmentFile = file;
        _error = null;
        _message = null;
      });
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = 'Could not select the attachment: $error';
          _message = null;
        });
      }
    }
  }

  Future<void> _pickDate({required bool isStartDate}) async {
    final today = _today();
    final firstDate = isStartDate ? today : (_startDate ?? today);
    final selectedDate = isStartDate ? _startDate : _endDate;
    final initialDate = selectedDate == null || selectedDate.isBefore(firstDate)
        ? firstDate
        : selectedDate;
    final picked = await showDatePicker(
      context: context,
      initialDate: initialDate,
      firstDate: firstDate,
      lastDate: DateTime(today.year + 2, today.month, today.day),
    );
    if (picked == null) return;

    setState(() {
      if (isStartDate) {
        _startDate = picked;
        if (_endDate != null && _endDate!.isBefore(picked)) {
          _endDate = null;
        }
      } else {
        _endDate = picked;
      }
      _error = null;
      _message = null;
    });
  }

  Future<void> _submit() async {
    if (_startDate == null || _endDate == null) {
      setState(() {
        _error = 'Choose the first and last day of your leave.';
        _message = null;
      });
      return;
    }
    if (_endDate!.isBefore(_startDate!)) {
      setState(() {
        _error = 'The last day cannot be before the first day.';
        _message = null;
      });
      return;
    }
    final reason = _reasonController.text.trim();
    if (reason.isEmpty) {
      setState(() {
        _error = 'Enter a reason for your request.';
        _message = null;
      });
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });
    final requestCollection = FirebaseFirestore.instance
        .collection('tenants')
        .doc(widget.identity.tenantId)
        .collection('leaveRequests');
    final requestRef = requestCollection.doc();
    String? attachmentPath;
    var attachmentUploaded = false;
    try {
      final selectedFile = _attachmentFile;
      LeaveAttachment? attachment;
      if (selectedFile != null) {
        final contentType = leaveAttachmentContentType(selectedFile.name);
        final fileSize = await selectedFile.length();
        final validationError = validateLeaveAttachment(
          selectedFile.name,
          fileSize ?? 0,
        );
        if (contentType == null ||
            validationError != null ||
            fileSize == null) {
          throw FormatException(
            validationError ?? 'Could not read the selected attachment.',
          );
        }
        final bytes = await selectedFile.readAsBytes();
        if (bytes.lengthInBytes != fileSize) {
          throw const FormatException(
            'The selected attachment changed while it was being read.',
          );
        }
        attachmentPath = leaveAttachmentStoragePath(
          widget.identity.tenantId,
          widget.identity.employeeId,
          requestRef.id,
        );
        await uploadLeaveAttachment(
          path: attachmentPath,
          bytes: bytes,
          contentType: contentType,
        );
        attachmentUploaded = true;
        attachment = LeaveAttachment(
          name: selectedFile.name,
          contentType: contentType,
          sizeBytes: bytes.lengthInBytes,
        );
      }
      await requestRef.set({
        'employeeId': widget.identity.employeeId,
        'employeeName': widget.identity.employeeName,
        'requestedBy': widget.identity.uid,
        'leaveType': _leaveType,
        'startDate': _isoDate(_startDate!),
        'endDate': _isoDate(_endDate!),
        'reason': reason,
        'status': 'pending',
        'createdAt': FieldValue.serverTimestamp(),
        if (attachment != null) 'attachment': attachment.toMap(),
      });
      if (!mounted) return;
      setState(() {
        _startDate = null;
        _endDate = null;
        _leaveType = 'annual';
        _reasonController.clear();
        _attachmentFile = null;
        _message = 'Your leave request was sent for review.';
      });
    } catch (error) {
      var message = error is FirebaseException
          ? error.message ?? error.code
          : error.toString();
      if (attachmentUploaded && attachmentPath != null) {
        try {
          await deleteLeaveAttachment(attachmentPath);
        } catch (cleanupError) {
          message =
              '$message The uploaded attachment could not be removed: $cleanupError';
        }
      }
      if (mounted) setState(() => _error = message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
          sliver: SliverList(
            delegate: SliverChildListDelegate([
              Text(
                'Requests are sent to your company for review. A request is not '
                'approved until its status changes.',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.secondary,
                  height: 1.45,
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
                        'Request leave',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 16),
                      DropdownButtonFormField<String>(
                        initialValue: _leaveType,
                        decoration: const InputDecoration(
                          labelText: 'Leave type',
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'annual',
                            child: Text('Annual leave'),
                          ),
                          DropdownMenuItem(
                            value: 'sick',
                            child: Text('Sick leave'),
                          ),
                          DropdownMenuItem(
                            value: 'other',
                            child: Text('Other'),
                          ),
                        ],
                        onChanged: _saving
                            ? null
                            : (value) {
                                if (value != null) {
                                  setState(() {
                                    _leaveType = value;
                                    _message = null;
                                  });
                                }
                              },
                      ),
                      const SizedBox(height: 12),
                      _DateField(
                        label: 'First day',
                        value: _startDate == null
                            ? null
                            : _formatDate(_isoDate(_startDate!)),
                        onTap: _saving
                            ? null
                            : () => _pickDate(isStartDate: true),
                      ),
                      const SizedBox(height: 12),
                      _DateField(
                        label: 'Last day',
                        value: _endDate == null
                            ? null
                            : _formatDate(_isoDate(_endDate!)),
                        onTap: _saving
                            ? null
                            : () => _pickDate(isStartDate: false),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _reasonController,
                        maxLines: 3,
                        maxLength: 1000,
                        enabled: !_saving,
                        decoration: const InputDecoration(labelText: 'Reason'),
                        onChanged: (_) {
                          if (_error != null || _message != null) {
                            setState(() {
                              _error = null;
                              _message = null;
                            });
                          }
                        },
                      ),
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: _saving ? null : _pickAttachment,
                        icon: const Icon(IconsaxPlusLinear.attach_square),
                        label: Text(
                          _attachmentFile?.name ?? 'Add supporting document',
                        ),
                      ),
                      const Padding(
                        padding: EdgeInsets.only(top: 4),
                        child: Text(
                          'Optional: PDF, JPEG, or PNG up to 5 MB.',
                          style: TextStyle(fontSize: 12),
                        ),
                      ),
                      if (_attachmentFile != null)
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: _saving
                                ? null
                                : () => setState(() => _attachmentFile = null),
                            child: const Text('Remove attachment'),
                          ),
                        ),
                      if (_error != null) ...[
                        const SizedBox(height: 4),
                        _InlineNotice(message: _error!, isError: true),
                      ],
                      if (_message != null) ...[
                        const SizedBox(height: 4),
                        _InlineNotice(message: _message!, isError: false),
                      ],
                      const SizedBox(height: 14),
                      SizedBox(
                        width: double.infinity,
                        height: 48,
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                            shape: const RoundedRectangleBorder(),
                          ),
                          onPressed: _saving ? null : _submit,
                          child: _saving
                              ? const Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    SegmentedLoadingIndicator(segmentSize: 2),
                                    SizedBox(width: 8),
                                    Text('Submitting...'),
                                  ],
                                )
                              : const Text('Submit request'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),
              const Text(
                'Your requests',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 10),
            ]),
          ),
        ),
        StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
          stream: _requestsStream,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverToBoxAdapter(
                  child: _MessageCard(
                    message:
                        'Could not load your leave requests: ${snapshot.error}',
                    isError: true,
                  ),
                ),
              );
            }
            if (!snapshot.hasData) {
              return const SliverPadding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverToBoxAdapter(
                  child: _MessageCard(
                    message: 'Loading requests...',
                    isLoading: true,
                  ),
                ),
              );
            }
            try {
              final requests = snapshot.data!.docs
                  .map(LeaveRequest.fromDocument)
                  .toList();
              if (requests.isEmpty) {
                return const SliverPadding(
                  padding: EdgeInsets.symmetric(horizontal: 20),
                  sliver: SliverToBoxAdapter(
                    child: _MessageCard(
                      message: 'You have not submitted any leave requests.',
                    ),
                  ),
                );
              }
              final requestIndexById = {
                for (var index = 0; index < requests.length; index++)
                  requests[index].id: index,
              };
              return SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, index) {
                      final request = requests[index];
                      return Padding(
                        key: ValueKey(request.id),
                        padding: const EdgeInsets.only(bottom: 10),
                        child: _LeaveRequestCard(
                          request: request,
                          attachmentPath: request.attachment == null
                              ? null
                              : leaveAttachmentStoragePath(
                                  widget.identity.tenantId,
                                  widget.identity.employeeId,
                                  request.id,
                                ),
                        ),
                      );
                    },
                    childCount: requests.length,
                    findChildIndexCallback: (key) => key is ValueKey<String>
                        ? requestIndexById[key.value]
                        : null,
                  ),
                ),
              );
            } on FormatException catch (error) {
              return SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverToBoxAdapter(
                  child: _MessageCard(
                    message: 'Could not read a leave request: ${error.message}',
                    isError: true,
                  ),
                ),
              );
            }
          },
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 32)),
      ],
    );
  }
}

class _DateField extends StatelessWidget {
  const _DateField({
    required this.label,
    required this.value,
    required this.onTap,
  });

  final String label;
  final String? value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: label,
          suffixIcon: const Icon(IconsaxPlusLinear.calendar_1, size: 18),
        ),
        child: Text(
          value ?? 'Choose date',
          style: TextStyle(
            color: value == null
                ? Theme.of(context).colorScheme.secondary
                : Theme.of(context).colorScheme.onSurface,
          ),
        ),
      ),
    );
  }
}

class LeaveRequest {
  const LeaveRequest({
    required this.id,
    required this.leaveType,
    required this.startDate,
    required this.endDate,
    required this.reason,
    required this.status,
    this.attachment,
  });

  factory LeaveRequest.fromDocument(
    QueryDocumentSnapshot<Map<String, dynamic>> document,
  ) {
    final data = document.data();
    final leaveType = data['leaveType'];
    final startDate = data['startDate'];
    final endDate = data['endDate'];
    final reason = data['reason'];
    final status = data['status'];
    if (leaveType is! String ||
        startDate is! String ||
        endDate is! String ||
        reason is! String ||
        status is! String) {
      throw const FormatException('The request has invalid fields.');
    }
    _parseDate(startDate);
    _parseDate(endDate);
    if (DateTime.parse(endDate).isBefore(DateTime.parse(startDate))) {
      throw const FormatException('The request has an invalid date range.');
    }
    final rawAttachment = data['attachment'];
    return LeaveRequest(
      id: document.id,
      leaveType: leaveType,
      startDate: startDate,
      endDate: endDate,
      reason: reason,
      status: status,
      attachment: rawAttachment == null
          ? null
          : LeaveAttachment.fromMap(rawAttachment),
    );
  }

  final String id;
  final String leaveType;
  final String startDate;
  final String endDate;
  final String reason;
  final String status;
  final LeaveAttachment? attachment;
}

class _LeaveRequestCard extends StatelessWidget {
  const _LeaveRequestCard({
    required this.request,
    required this.attachmentPath,
  });

  final LeaveRequest request;
  final String? attachmentPath;

  @override
  Widget build(BuildContext context) {
    final start = _parseDate(request.startDate);
    final end = _parseDate(request.endDate);
    final days = end.difference(start).inDays + 1;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _leaveTypeLabel(request.leaveType),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 5),
                      Text(
                        '${_formatDate(request.startDate)} – '
                        '${_formatDate(request.endDate)} · $days '
                        '${days == 1 ? 'day' : 'days'}',
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.secondary,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                ),
                StatusChip(
                  label: _capitalize(request.status),
                  approved: request.status == 'approved',
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(request.reason),
            if (request.attachment != null && attachmentPath != null) ...[
              const SizedBox(height: 8),
              _LeaveAttachmentButton(
                path: attachmentPath!,
                attachment: request.attachment!,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _LeaveAttachmentButton extends StatefulWidget {
  const _LeaveAttachmentButton({required this.path, required this.attachment});

  final String path;
  final LeaveAttachment attachment;

  @override
  State<_LeaveAttachmentButton> createState() => _LeaveAttachmentButtonState();
}

class _LeaveAttachmentButtonState extends State<_LeaveAttachmentButton> {
  bool _loading = false;
  String? _error;

  Future<void> _openAttachment() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final bytes = await readStorageFile(widget.path);
      if (bytes == null) throw StateError('The attachment is empty.');
      if (!mounted) return;
      if (widget.attachment.contentType == 'application/pdf') {
        await Printing.layoutPdf(
          name: widget.attachment.name,
          onLayout: (_) async => bytes,
        );
      } else {
        await showDialog<void>(
          context: context,
          builder: (context) => Dialog(
            child: InteractiveViewer(
              child: Image.memory(bytes, fit: BoxFit.contain),
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted) setState(() => _error = 'Could not open attachment: $error');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        OutlinedButton.icon(
          onPressed: _loading ? null : _openAttachment,
          icon: _loading
              ? const SegmentedLoadingIndicator(segmentSize: 2)
              : const Icon(IconsaxPlusLinear.attach_square),
          label: Text(_loading ? 'Opening...' : 'View supporting document'),
        ),
        if (_error != null) _InlineNotice(message: _error!, isError: true),
      ],
    );
  }
}

class PayslipsPage extends StatefulWidget {
  const PayslipsPage({super.key, required this.identity});

  final EmployeeIdentity identity;

  @override
  State<PayslipsPage> createState() => _PayslipsPageState();
}

class _PayslipsPageState extends State<PayslipsPage> {
  late final Stream<QuerySnapshot<Map<String, dynamic>>> _payslipsStream;

  @override
  void initState() {
    super.initState();
    _payslipsStream = FirebaseFirestore.instance
        .collectionGroup('payslips')
        .where('employeeId', isEqualTo: widget.identity.employeeId)
        .where('tenantId', isEqualTo: widget.identity.tenantId)
        .orderBy('period', descending: true)
        .snapshots();
  }

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
          sliver: SliverList(
            delegate: SliverChildListDelegate([
              Text(
                'Only finalized payslips for your employee profile are shown here.',
                style: TextStyle(
                  color: Theme.of(context).colorScheme.secondary,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 16),
            ]),
          ),
        ),
        StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
          stream: _payslipsStream,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverToBoxAdapter(
                  child: _MessageCard(
                    message: 'Could not load your payslips: ${snapshot.error}',
                    isError: true,
                  ),
                ),
              );
            }
            if (!snapshot.hasData) {
              return const SliverPadding(
                padding: EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverToBoxAdapter(
                  child: _MessageCard(
                    message: 'Loading payslips...',
                    isLoading: true,
                  ),
                ),
              );
            }
            try {
              final payslips = snapshot.data!.docs
                  .map((document) => EmployeePayslip.fromMap(document.data()))
                  .toList();
              if (payslips.isEmpty) {
                return const SliverPadding(
                  padding: EdgeInsets.symmetric(horizontal: 20),
                  sliver: SliverToBoxAdapter(
                    child: _MessageCard(
                      message: 'No finalized payslips are available for your profile yet.',
                    ),
                  ),
                );
              }
              final payslipIndexByPeriod = {
                for (var index = 0; index < payslips.length; index++)
                  payslips[index].period: index,
              };
              return SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, index) {
                      final payslip = payslips[index];
                      return Padding(
                        key: ValueKey(payslip.period),
                        padding: const EdgeInsets.only(bottom: 12),
                        child: _PayslipCard(
                          payslip: payslip,
                          companyName: widget.identity.companyName,
                          yearToDate: _yearToDateTotals(payslips, payslip),
                        ),
                      );
                    },
                    childCount: payslips.length,
                    findChildIndexCallback: (key) => key is ValueKey<String>
                        ? payslipIndexByPeriod[key.value]
                        : null,
                  ),
                ),
              );
            } on FormatException catch (error) {
              return SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverToBoxAdapter(
                  child: _MessageCard(
                    message: 'Could not read a payslip: ${error.message}',
                    isError: true,
                  ),
                ),
              );
            }
          },
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 32)),
      ],
    );
  }
}

class EmployeePayslip {
  const EmployeePayslip({
    required this.fullName,
    required this.jobTitle,
    this.employeeId,
    this.idNumber,
    this.dateOfBirth,
    this.taxNumber,
    this.paypoint,
    this.startDate,
    this.grade,
    this.costCentre,
    required this.period,
    required this.grossCents,
    required this.netCents,
    required this.payeCents,
    required this.employeeContributionCents,
    required this.employerContributionCents,
    required this.ratesVersion,
    required this.basicCents,
    required this.lines,
  });

  factory EmployeePayslip.fromMap(Map<String, dynamic> data) {
    String requiredString(String key) {
      final value = data[key];
      if (value is! String || value.isEmpty) {
        throw FormatException('Missing or invalid $key.');
      }
      return value;
    }

    String? optionalString(String key) {
      final value = data[key];
      if (value == null) return null;
      if (value is! String) {
        throw FormatException('Invalid $key.');
      }
      return value.isEmpty ? null : value;
    }

    int requiredInt(String key) {
      final value = data[key];
      if (value is! int || value < 0) {
        throw FormatException('Missing or invalid $key.');
      }
      return value;
    }

    final grossCents = requiredInt('grossCents');
    final rawLines = data['lines'];
    if (rawLines != null && rawLines is! List) {
      throw const FormatException('Invalid payslip line items.');
    }
    final lines = <PayslipLine>[];
    for (final rawLine in (rawLines as List?) ?? const []) {
      if (rawLine is! Map) {
        throw const FormatException('Invalid payslip line item.');
      }
      final line = Map<String, dynamic>.from(rawLine);
      final name = line['name'];
      final kind = line['kind'];
      final amount = line['amountCents'];
      final taxable = line['taxable'];
      if (name is! String ||
          (kind != 'earning' && kind != 'deduction') ||
          amount is! int ||
          amount < 0 ||
          (taxable != null && taxable is! bool)) {
        throw const FormatException('Invalid payslip line item.');
      }
      lines.add(
        PayslipLine(
          name: name,
          kind: kind as String,
          amountCents: amount,
          taxable: taxable == true,
        ),
      );
    }

    final period = requiredString('period');
    if (!RegExp(r'^\d{4}-(0[1-9]|1[0-2])$').hasMatch(period)) {
      throw const FormatException('Invalid payslip period.');
    }
    final basicCents = data['basicCents'];
    if (basicCents != null && (basicCents is! int || basicCents < 0)) {
      throw const FormatException('Invalid basicCents.');
    }
    return EmployeePayslip(
      fullName: requiredString('fullName'),
      jobTitle: requiredString('jobTitle'),
      employeeId: optionalString('employeeId'),
      idNumber: optionalString('idNumber'),
      dateOfBirth: optionalString('dateOfBirth'),
      taxNumber: optionalString('taxNumber'),
      paypoint: optionalString('paypoint'),
      startDate: optionalString('startDate'),
      grade: optionalString('grade'),
      costCentre: optionalString('costCentre'),
      period: period,
      grossCents: grossCents,
      netCents: requiredInt('netCents'),
      payeCents: requiredInt('payeCents'),
      employeeContributionCents: requiredInt('employeeContributionCents'),
      employerContributionCents: requiredInt('employerContributionCents'),
      ratesVersion: requiredString('ratesVersion'),
      basicCents: basicCents as int? ?? grossCents,
      lines: List.unmodifiable(lines),
    );
  }

  final String fullName;
  final String jobTitle;
  final String? employeeId;
  final String? idNumber;
  final String? dateOfBirth;
  final String? taxNumber;
  final String? paypoint;
  final String? startDate;
  final String? grade;
  final String? costCentre;
  final String period;
  final int grossCents;
  final int netCents;
  final int payeCents;
  final int employeeContributionCents;
  final int employerContributionCents;
  final String ratesVersion;
  final int basicCents;
  final List<PayslipLine> lines;
}

Map<String, int> _yearToDateTotals(
  List<EmployeePayslip> payslips,
  EmployeePayslip current,
) {
  final year = current.period.substring(0, 4);
  final yearToDate = payslips.where(
    (payslip) =>
        payslip.period.startsWith('$year-') &&
        payslip.period.compareTo(current.period) <= 0,
  );
  return {
    'grossCents': yearToDate.fold(0, (total, slip) => total + slip.grossCents),
    'employeeContributionCents': yearToDate.fold(
      0,
      (total, slip) => total + slip.employeeContributionCents,
    ),
    'employerContributionCents': yearToDate.fold(
      0,
      (total, slip) => total + slip.employerContributionCents,
    ),
    'otherDeductionsCents': yearToDate.fold(
      0,
      (total, slip) =>
          total +
          slip.lines
              .where((line) => line.kind == 'deduction')
              .fold(0, (sum, line) => sum + line.amountCents),
    ),
    'payeCents': yearToDate.fold(0, (total, slip) => total + slip.payeCents),
  };
}

class PayslipLine {
  const PayslipLine({
    required this.name,
    required this.kind,
    required this.amountCents,
    required this.taxable,
  });

  final String name;
  final String kind;
  final int amountCents;
  final bool taxable;
}

class _PayslipCard extends StatefulWidget {
  const _PayslipCard({
    required this.payslip,
    required this.companyName,
    required this.yearToDate,
  });

  final EmployeePayslip payslip;
  final String companyName;
  final Map<String, int> yearToDate;

  @override
  State<_PayslipCard> createState() => _PayslipCardState();
}

class _PayslipCardState extends State<_PayslipCard> {
  bool _expanded = false;
  bool _exporting = false;

  Future<void> _savePdf() async {
    setState(() => _exporting = true);
    try {
      final document = createPayslipPdf(
        widget.companyName,
        widget.payslip,
        yearToDate: widget.yearToDate,
      );
      final safeName = widget.payslip.fullName.replaceAll(
        RegExp(r'[^\w.-]+'),
        '_',
      );
      await Printing.layoutPdf(
        name: 'payslip_${widget.payslip.period}_$safeName.pdf',
        onLayout: (_) => document.save(),
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not create payslip PDF: $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final payslip = widget.payslip;
    final period = _payslipPeriodFormatter.format(
      DateTime(
        int.parse(payslip.period.substring(0, 4)),
        int.parse(payslip.period.substring(5, 7)),
      ),
    );
    final deductionCents = payslip.grossCents - payslip.netCents;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        period,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        payslip.jobTitle,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.secondary,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Save payslip PDF',
                  onPressed: _exporting ? null : _savePdf,
                  icon: _exporting
                      ? const SegmentedLoadingIndicator(segmentSize: 1.2)
                      : const Icon(IconsaxPlusLinear.document_download),
                  style: IconButton.styleFrom(
                    side: BorderSide(color: Theme.of(context).dividerColor),
                    shape: const RoundedRectangleBorder(),
                  ),
                ),
              ],
            ),
            if (payslip.ratesVersion.toUpperCase().contains('EXAMPLE')) ...[
              const SizedBox(height: 12),
              const _MessageCard(
                message: 'Example rates were used. This is for testing only.',
              ),
            ],
            const SizedBox(height: 16),
            Divider(color: Theme.of(context).dividerColor),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: _PayMetric(
                    label: 'Gross pay',
                    value: _formatMoney(payslip.grossCents),
                  ),
                ),
                Expanded(
                  child: _PayMetric(
                    label: 'Deductions',
                    value: _formatMoney(deductionCents),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            _PayMetric(
              label: 'Net pay',
              value: _formatMoney(payslip.netCents),
              emphasized: true,
            ),
            const SizedBox(height: 14),
            InkWell(
              onTap: () => setState(() => _expanded = !_expanded),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Payslip breakdown',
                      style: TextStyle(fontWeight: FontWeight.w600),
                    ),
                    Icon(
                      _expanded
                          ? IconsaxPlusLinear.arrow_up
                          : IconsaxPlusLinear.arrow_down,
                    ),
                  ],
                ),
              ),
            ),
            if (_expanded) ...[
              const SizedBox(height: 10),
              _BreakdownRow(
                label: 'Basic salary',
                value: _formatMoney(payslip.basicCents),
              ),
              for (final line in payslip.lines)
                _BreakdownRow(
                  label:
                      '${line.name}${line.kind == 'earning' && !line.taxable ? ' (not taxable)' : ''}',
                  value: _formatMoney(line.amountCents),
                ),
              _BreakdownRow(
                label: 'PAYE',
                value: _formatMoney(payslip.payeCents),
              ),
              _BreakdownRow(
                label: 'Provident fund (employee)',
                value: _formatMoney(payslip.employeeContributionCents),
              ),
              _BreakdownRow(
                label: 'Provident fund (employer)',
                value: _formatMoney(payslip.employerContributionCents),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _PayMetric extends StatelessWidget {
  const _PayMetric({
    required this.label,
    required this.value,
    this.emphasized = false,
  });

  final String label;
  final String value;
  final bool emphasized;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            color: Theme.of(context).colorScheme.secondary,
            fontSize: 13,
          ),
        ),
        const SizedBox(height: 3),
        Text(
          value,
          style: TextStyle(
            fontSize: emphasized ? 18 : 15,
            fontWeight: emphasized ? FontWeight.w700 : FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _BreakdownRow extends StatelessWidget {
  const _BreakdownRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(color: Theme.of(context).colorScheme.secondary),
            ),
          ),
          Text(value),
        ],
      ),
    );
  }
}

class _EmployeeAvatar extends StatefulWidget {
  const _EmployeeAvatar({required this.path});

  final String path;

  @override
  State<_EmployeeAvatar> createState() => _EmployeeAvatarState();
}

class _EmployeeAvatarState extends State<_EmployeeAvatar> {
  late final Future<Uint8List?> _photo;

  @override
  void initState() {
    super.initState();
    _photo = readStorageFile(widget.path);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Uint8List?>(
      future: _photo,
      builder: (context, snapshot) {
        final bytes = snapshot.data;
        return Tooltip(
          message: snapshot.hasError
              ? 'Could not load profile photo'
              : 'Employee profile photo',
          child: CircleAvatar(
            radius: 18,
            backgroundColor: Theme.of(context).colorScheme.surface,
            backgroundImage: bytes == null ? null : MemoryImage(bytes),
            child: bytes != null
                ? null
                : snapshot.connectionState == ConnectionState.waiting
                ? const SegmentedLoadingIndicator(segmentSize: 1)
                : const Icon(IconsaxPlusLinear.profile_circle, size: 20),
          ),
        );
      },
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, this.approved = false});

  final String label;
  final bool approved;

  @override
  Widget build(BuildContext context) {
    final color = approved
        ? const Color(0xFF0F7B4F)
        : label.toLowerCase() == 'declined'
        ? Theme.of(context).colorScheme.error
        : Theme.of(context).colorScheme.secondary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(border: Border.all(color: color)),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 11,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _MessageCard extends StatelessWidget {
  const _MessageCard({
    required this.message,
    this.isError = false,
    this.isLoading = false,
  });

  final String message;
  final bool isError;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (isLoading) ...[
              const Center(child: SegmentedLoadingIndicator(segmentSize: 4)),
              const SizedBox(height: 12),
            ],
            Text(
              message,
              style: TextStyle(
                color: isError
                    ? Theme.of(context).colorScheme.error
                    : Theme.of(context).colorScheme.secondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InlineNotice extends StatelessWidget {
  const _InlineNotice({required this.message, required this.isError});

  final String message;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    return Text(
      message,
      style: TextStyle(
        color: isError
            ? Theme.of(context).colorScheme.error
            : const Color(0xFF0F7B4F),
        fontSize: 13,
      ),
    );
  }
}

DateTime _today() {
  final now = DateTime.now();
  return DateTime(now.year, now.month, now.day);
}

DateTime _parseDate(String value) {
  final date = DateTime.tryParse(value);
  if (date == null) throw FormatException('Invalid date "$value".');
  return DateTime(date.year, date.month, date.day);
}

String _isoDate(DateTime date) =>
    '${date.year.toString().padLeft(4, '0')}-'
    '${date.month.toString().padLeft(2, '0')}-'
    '${date.day.toString().padLeft(2, '0')}';

String _formatDate(String value) => _dateFormatter.format(_parseDate(value));

String _formatMoney(int cents) => 'E ${_moneyFormatter.format(cents / 100)}';

String _leaveTypeLabel(String leaveType) => switch (leaveType) {
  'annual' => 'Annual leave',
  'sick' => 'Sick leave',
  'other' => 'Other',
  _ => leaveType,
};

String _capitalize(String value) =>
    value.isEmpty ? value : '${value[0].toUpperCase()}${value.substring(1)}';
