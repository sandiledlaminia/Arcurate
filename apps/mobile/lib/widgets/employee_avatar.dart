import 'dart:typed_data';

import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../employee_storage.dart';
import 'segmented_loading_indicator.dart';

/// The employee's profile photo, or a generic user icon when they have none.
class EmployeeAvatar extends StatefulWidget {
  const EmployeeAvatar({super.key, required this.path, this.radius = 18});

  final String? path;
  final double radius;

  @override
  State<EmployeeAvatar> createState() => _EmployeeAvatarState();
}

class _EmployeeAvatarState extends State<EmployeeAvatar> {
  Future<Uint8List?>? _photo;

  @override
  void initState() {
    super.initState();
    _photo = _load();
  }

  @override
  void didUpdateWidget(EmployeeAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.path != widget.path) _photo = _load();
  }

  Future<Uint8List?>? _load() {
    final path = widget.path;
    return path == null ? null : readStorageFile(path);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return FutureBuilder<Uint8List?>(
      future: _photo,
      builder: (context, snapshot) {
        final bytes = snapshot.data;
        final loading =
            _photo != null &&
            snapshot.connectionState == ConnectionState.waiting;
        return CircleAvatar(
          radius: widget.radius,
          backgroundColor: scheme.surface,
          foregroundColor: scheme.secondary,
          backgroundImage: bytes == null ? null : MemoryImage(bytes),
          child: bytes != null
              ? null
              : loading
              ? const SegmentedLoadingIndicator(segmentSize: 1)
              : Icon(LucideIcons.user, size: widget.radius * 1.1),
        );
      },
    );
  }
}
